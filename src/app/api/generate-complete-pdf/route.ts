import { NextRequest, NextResponse } from 'next/server';
import puppeteer, { Browser } from 'puppeteer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

interface PageInfo {
  title: string;
  url: string;
  level: number;
  content?: string;
  children?: PageInfo[];
}

export async function POST(req: NextRequest) {
  let browser: Browser | undefined;
  let requestBody: { url: string; sessionId?: string } | undefined;
  
  try {
    requestBody = await req.json();
    
    if (!requestBody || typeof requestBody !== 'object') {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    const { url: baseUrl, sessionId } = requestBody as { url: string; sessionId?: string };

    if (!baseUrl) {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    console.log('Generating complete website PDF for:', baseUrl);

    // Helper function to update progress
    const updateProgress = async (stage: string, progress: number, message: string, extras: Record<string, unknown> = {}) => {
      if (sessionId) {
        try {
          await fetch(`${req.nextUrl.origin}/api/progress`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId, stage, progress, message, ...extras })
          });
        } catch (error) {
          console.error('Failed to update progress:', error);
        }
      }
    };

    await updateProgress('initializing', 5, 'Launching browser...');

    // Launch browser
    browser = await puppeteer.launch({
      headless: true,
      protocolTimeout: 0,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
        '--disable-web-security',
        '--disable-features=VizDisplayCompositor'
      ]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 800 });
    page.setDefaultTimeout(0);

    // Step 1: Extract navigation structure with better depth handling
    console.log('Extracting navigation structure...');
    await updateProgress('extracting', 15, 'Extracting website navigation structure...');
    
    // Handle redirects by following them
    let finalUrl = baseUrl;
    try {
      const response = await page.goto(baseUrl, { waitUntil: 'networkidle2', timeout: 0 });
      if (response) {
        finalUrl = response.url();
        console.log(`Final URL after redirects: ${finalUrl}`);
      }
    } catch (navigationError) {
      console.error('Error during navigation:', navigationError);
      throw new Error(`Failed to navigate to ${baseUrl}: ${navigationError instanceof Error ? navigationError.message : 'Unknown navigation error'}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 2000));

    // First, expand all collapsible navigation sections
    console.log('Expanding collapsible navigation sections...');
    await page.evaluate(() => {
      // Find all navigation links that might have collapsible content
      const navLinks = document.querySelectorAll('nav a[class*="flex items-center justify-between"]');
      navLinks.forEach(link => {
        const listItem = link.closest('li');
        if (listItem) {
          // Look for hidden/collapsed content
          const hiddenDiv = listItem.querySelector('div[aria-hidden="true"]');
          if (hiddenDiv && link instanceof HTMLElement) {
            console.log(`Expanding section: ${link.textContent?.trim()}`);
            link.click();
          }
        }
      });
    });
    
    // Wait for all expansions to complete
    await new Promise(resolve => setTimeout(resolve, 1000));

    const navigationStructure = await page.evaluate((baseUrl, finalUrl) => {
      const pages: PageInfo[] = [];
      const visitedUrls = new Set<string>();
      const baseUrlObj = new URL(finalUrl); // Use final URL after redirects
      
      console.log(`Using final URL for navigation extraction: ${finalUrl}`);
      
      // Enhanced navigation selectors for different documentation sites
      const navSelectors = [
        // Anthropic docs specific selectors (highest priority)
        '#navigation-items',
        '#sidebar-content', 
        '#sidebar',
        'div[id="navigation-items"]',
        'div[id="sidebar-content"]',
        // React docs and modern documentation
        'nav[role="navigation"]',
        '.sidebar',
        '.navigation',
        '.docs-sidebar',
        '.doc-sidebar',
        '.site-sidebar',
        // GitHub docs, GitBook, and similar
        '.markdown-body nav',
        '.gitbook-navigation',
        '.book-summary',
        // WordPress, Drupal, and CMS-based sites
        '.menu',
        '.nav-menu',
        '.main-navigation',
        '.primary-navigation',
        // Documentation frameworks
        '.docusaurus-sidebar',
        '.nextra-sidebar',
        '.vuepress-sidebar',
        '.mkdocs-sidebar',
        '.sphinx-sidebar',
        // Generic patterns
        '[class*="nav"]',
        '[class*="sidebar"]',
        '[class*="menu"]',
        '[class*="toc"]',
        '[data-testid*="nav"]',
        '[data-testid*="sidebar"]',
        '.docs-nav',
        '.doc-nav',
        '.site-nav',
        // Additional selectors for various frameworks
        '[class*="Sidebar"]',
        '[class*="Navigation"]',
        '[class*="Toc"]',
        '[role="complementary"]',
        '.toc',
        '.table-of-contents',
        // ID-based selectors
        '[id*="sidebar"]',
        '[id*="navigation"]',
        '[id*="nav"]',
        '[id*="menu"]',
        '[id*="toc"]',
        // Mintlify and modern docs
        'aside[data-testid="sidebar"]',
        'div[data-testid="navigation"]',
        // Specific documentation tools
        '.rst-other-versions', // Read the Docs
        '.wy-nav-side', // Sphinx/Read the Docs
        '.md-nav', // Material for MkDocs
        '.navbar-nav', // Bootstrap-based docs
      ];
      
      let navContainer = null;
      for (const selector of navSelectors) {
        navContainer = document.querySelector(selector);
        if (navContainer && navContainer.querySelectorAll('a[href]').length > 3) {
          console.log(`Found navigation with selector: ${selector}`);
          break;
        }
      }
      
      // Fallback: find container with most internal links
      if (!navContainer) {
        console.log('No navigation container found with predefined selectors, searching for fallback...');
        const containers = document.querySelectorAll('div, aside, section, nav');
        let maxLinks = 0;
        for (const container of containers) {
          const links = container.querySelectorAll('a[href]');
          let internalLinkCount = 0;
          links.forEach(link => {
            const href = link.getAttribute('href');
            if (href && (href.startsWith('/') || href.includes(baseUrlObj.hostname))) {
              internalLinkCount++;
            }
          });
          
          if (internalLinkCount > maxLinks && internalLinkCount > 3) {
            maxLinks = internalLinkCount;
            navContainer = container;
            console.log(`Found fallback navigation container with ${internalLinkCount} links`);
          }
        }
      }
      
      if (!navContainer) {
        console.error('No navigation container found at all');
        return pages;
      }
      
      console.log('Found navigation container:', navContainer.className || navContainer.tagName);
      
      // Enhanced link extraction with proper hierarchical structure
      const extractLinksRecursively = (container: Element): void => {
        // Find all navigation list items, including both visible and recently expanded ones
        const listItems = container.querySelectorAll('li');
        
        listItems.forEach(listItem => {
          // Get the direct link in this list item - try multiple patterns
          let directLink = listItem.querySelector(':scope > a');
          if (!directLink) {
            // Fallback for Anthropic docs structure
            directLink = listItem.querySelector('a.nav-anchor');
          }
          if (!directLink) {
            // General fallback
            directLink = listItem.querySelector('a[href]');
          }
          
          if (directLink) {
            const href = directLink.getAttribute('href');
            if (href) {
              let fullUrl;
              try {
                fullUrl = new URL(href, finalUrl).href; // Use finalUrl instead of baseUrl
              } catch {
                return;
              }
              
              const linkUrl = new URL(fullUrl);
              if (linkUrl.hostname !== baseUrlObj.hostname) return;
              if (visitedUrls.has(fullUrl)) return;
              visitedUrls.add(fullUrl);
              
              if (linkUrl.pathname === new URL(finalUrl).pathname && linkUrl.hash) return;
              
              const title = directLink.textContent?.trim() || `Page ${pages.length + 1}`;
              if (title.length < 2 || title.toLowerCase().includes('skip to')) return;
              
              // Enhanced level detection for different documentation sites
              let itemLevel = 1;
              
              // Check for Anthropic docs specific classes
              if (directLink.classList.contains('font-semibold') || 
                  directLink.classList.contains('text-primary')) {
                itemLevel = 1; // Main section
              } else if (directLink.classList.contains('font-medium') || 
                        directLink.classList.contains('text-gray-600')) {
                itemLevel = 2; // Sub-section
              }
              // Check for React docs classes
              else if (directLink.classList.contains('font-bold')) {
                itemLevel = 1;
              } else if (directLink.classList.contains('text-secondary') || 
                        directLink.classList.contains('text-sm')) {
                itemLevel = 2;
              }
              // Check for common documentation framework classes
              else if (directLink.classList.contains('toc-level-1') || 
                      directLink.classList.contains('level-1') ||
                      directLink.classList.contains('nav-level-1') ||
                      directLink.parentElement?.classList.contains('toc-level-1')) {
                itemLevel = 1;
              } else if (directLink.classList.contains('toc-level-2') || 
                        directLink.classList.contains('level-2') ||
                        directLink.classList.contains('nav-level-2') ||
                        directLink.parentElement?.classList.contains('toc-level-2')) {
                itemLevel = 2;
              } else if (directLink.classList.contains('toc-level-3') || 
                        directLink.classList.contains('level-3') ||
                        directLink.classList.contains('nav-level-3') ||
                        directLink.parentElement?.classList.contains('toc-level-3')) {
                itemLevel = 3;
              }
              // Check for heading-based links (h1, h2, h3, etc.)
              else if (directLink.getAttribute('data-level')) {
                itemLevel = parseInt(directLink.getAttribute('data-level') || '1');
              }
              // Check for Bootstrap/Material UI classes
              else if (directLink.classList.contains('nav-link-primary') || 
                      directLink.classList.contains('primary')) {
                itemLevel = 1;
              } else if (directLink.classList.contains('nav-link-secondary') || 
                        directLink.classList.contains('secondary')) {
                itemLevel = 2;
              }
              // Check for GitBook/Gitiles style
              else if (directLink.classList.contains('chapter') || 
                      directLink.classList.contains('summary-title')) {
                itemLevel = 1;
              } else if (directLink.classList.contains('section') || 
                        directLink.classList.contains('summary-subtitle')) {
                itemLevel = 2;
              }
              // Fallback: calculate based on nesting depth
              else {
                itemLevel = getElementDepth(listItem, container);
              }
              
              pages.push({
                title,
                url: fullUrl,
                level: Math.min(itemLevel, 4)
              });
              
              console.log(`Added: ${title} (Level ${itemLevel})`);
            }
          }
        });
      }
      
      // Helper function to determine nesting depth - simplified
      function getElementDepth(element: Element, container: Element): number {
        let depth = 1;
        let current: Element | null = element;
        
        // Count parent UL elements
        while (current && current !== container) {
          current = current.parentElement;
          if (current && (current.tagName === 'UL' || current.tagName === 'OL')) {
            depth++;
          }
        }
        
        return Math.max(1, depth - 1); // Adjust to start from 1
      }
      
      // Start extraction
      extractLinksRecursively(navContainer);
      
      // Also handle expandable sections (details/summary elements)
      const expandableSections = navContainer.querySelectorAll('details, [class*="expand"], [class*="collaps"]');
      expandableSections.forEach(section => {
        // Try to expand it
        if (section.tagName === 'DETAILS') {
          (section as HTMLDetailsElement).open = true;
        }
        
        // Extract links from expandable sections
        const sectionLinks = section.querySelectorAll('a[href]');
        sectionLinks.forEach(link => {
          const href = link.getAttribute('href');
          if (!href) return;
          
          let fullUrl;
          try {
            fullUrl = new URL(href, baseUrl).href;
          } catch {
            return;
          }
          
          const linkUrl = new URL(fullUrl);
          if (linkUrl.hostname !== baseUrlObj.hostname) return;
          if (visitedUrls.has(fullUrl)) return;
          visitedUrls.add(fullUrl);
          
          const title = link.textContent?.trim() || `Page ${pages.length + 1}`;
          if (title.length < 2) return;
          
          pages.push({
            title,
            url: fullUrl,
            level: 2 // Expandable content is usually sub-level
          });
          
          console.log(`Added from expandable: ${title} (Level 2)`);
        });
      });
      
      // Also try to find "Next" or pagination links
      const nextLinks = document.querySelectorAll('a[href*="next"], .next, [class*="next"], a[aria-label*="next"]');
      nextLinks.forEach(link => {
        const href = link.getAttribute('href');
        if (!href) return;
        
        let fullUrl;
        try {
          fullUrl = new URL(href, baseUrl).href;
        } catch {
          return;
        }
        
        const linkUrl = new URL(fullUrl);
        if (linkUrl.hostname !== baseUrlObj.hostname) return;
        if (visitedUrls.has(fullUrl)) return;
        visitedUrls.add(fullUrl);
        
        const title = link.textContent?.trim() || 'Next Page';
        pages.push({
          title,
          url: fullUrl,
          level: 1
        });
      });
      
      return pages;
    }, baseUrl, finalUrl);

    // Step 2: Extract content from each page with parallel processing
    console.log('Extracting content from each page...');
    await updateProgress('processing', 25, `Found ${navigationStructure.length} pages to process`, { totalPages: navigationStructure.length });
    const pagesWithContent: PageInfo[] = [];
    
    // Process pages in batches for better performance
    const batchSize = 3; // Increase back to 3 for better throughput
    const maxPages = navigationStructure.length; // Remove limit - get ALL pages for completeness
    
    console.log(`Found ${navigationStructure.length} pages to process (limiting to ${maxPages})`);

    if (navigationStructure.length === 0) {
      return NextResponse.json({ error: 'No navigation pages found' }, { status: 400 });
    }
    
    for (let i = 0; i < maxPages; i += batchSize) {
      const batch = navigationStructure.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (pageInfo, batchIndex) => {
        const globalIndex = i + batchIndex;
        console.log(`Processing page ${globalIndex + 1}/${maxPages}: ${pageInfo.title}`);
        
        // Create a new page for each batch item to avoid conflicts
        const pageInstance = await browser!.newPage();
        pageInstance.setDefaultTimeout(0);
        
        try {
          await pageInstance.goto(pageInfo.url, { 
            waitUntil: 'networkidle2',
            timeout: 0
          });
          
          // Wait for dynamic content to fully load
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          const content = await pageInstance.evaluate(() => {
            // Only remove true navigation and advertising elements, keep content structure
            const selectorsToRemove = [
              '.sidebar:not(.content-sidebar)', // Keep content sidebars like TOC
              '.social-share', 
              '.ad', 
              '.advertisement',
              '[class*="cookie"]',
              '[class*="popup"]',
              '[class*="modal"]',
              '.breadcrumb-nav', // Remove only nav breadcrumbs, not content breadcrumbs
              '[aria-label="site navigation"]',
              '[aria-label="main navigation"]'
            ];
            
            // Remove unwanted elements
            selectorsToRemove.forEach(selector => {
              const elements = document.querySelectorAll(selector);
              elements.forEach(el => el.remove());
            });
            
            // Preserve table of contents and important structural elements
            const tocSelectors = [
              '.toc', '.table-of-contents', '.contents', 
              '[class*="toc"]', '[id*="toc"]',
              '.outline', '.sidebar-content', '.doc-sidebar'
            ];
            
            // Find and preserve TOC elements
            let tocHTML = '';
            tocSelectors.forEach(selector => {
              const tocEl = document.querySelector(selector);
              if (tocEl && tocEl.textContent && tocEl.textContent.trim().length > 50) {
                tocHTML += `<div class="preserved-toc">${tocEl.outerHTML}</div>`;
              }
            });
            
            // Find main content with better selectors - look for Anthropic docs specific structure
            const contentSelectors = [
              '.docs-content', // Anthropic docs main content
              '[class*="markdown"]', // Common markdown content
              'main', 
              '[role="main"]', 
              '.main-content', 
              '.content', 
              '.article', 
              'article', 
              '.post-content', 
              '.entry-content',
              '.doc-content',
              '[class*="content"]'
            ];
            
            let mainContent = null;
            for (const selector of contentSelectors) {
              mainContent = document.querySelector(selector);
              if (mainContent && mainContent.textContent && mainContent.textContent.trim().length > 100) {
                console.log(`Found main content with selector: ${selector}`);
                break;
              }
            }
            
            if (!mainContent) {
              // Fallback: look for the largest meaningful text container
              const allDivs = document.querySelectorAll('div, section, article');
              let largestDiv = null;
              let maxLength = 0;
              
              allDivs.forEach(div => {
                const text = div.textContent?.trim() || '';
                if (text.length > maxLength && text.length > 200) {
                  maxLength = text.length;
                  largestDiv = div;
                }
              });
              
              mainContent = largestDiv || document.body;
            }
            
            // Combine TOC and main content
            const finalContent = tocHTML + (mainContent?.innerHTML || '');
            
            return finalContent;
          });
          
          await pageInstance.close();
          
          return {
            ...pageInfo,
            content
          };
          
        } catch (error) {
          console.error(`Error processing page ${pageInfo.title}:`, error);
          await pageInstance.close();
          
          return {
            ...pageInfo,
            content: `<p><em>Error loading content for ${pageInfo.title}</em></p>`
          };
        }
      });
      
      // Wait for the current batch to complete
      const batchResults = await Promise.all(batchPromises);
      pagesWithContent.push(...batchResults);
      
      console.log(`Batch ${Math.floor(i/batchSize) + 1} completed. Processed ${pagesWithContent.length}/${maxPages} pages`);
      
      // Update progress based on pages processed
      const progressPercent = Math.min(25 + (pagesWithContent.length / maxPages) * 60, 85);
      await updateProgress('processing', progressPercent, `Processed ${pagesWithContent.length}/${maxPages} pages`, { 
        processedPages: pagesWithContent.length, 
        totalPages: maxPages 
      });
      
      // Brief pause between batches to avoid overwhelming the server
      if (i + batchSize < maxPages) {
        await new Promise(resolve => setTimeout(resolve, 1000)); // Increase pause for stability
      }
    }

    // Step 3: Generate combined HTML for PDF
    await updateProgress('generating', 88, 'Generating PDF document...');
    const websiteTitle = await page.evaluate(() => document.title || 'Website Documentation');
    
    // Function to generate nested table of contents
    function generateNestedTOC(pages: PageInfo[]): string {
      let tocHtml = '<ul>';
      let currentLevel = 1;
      const levelStack: number[] = [1];
      
      pages.forEach((pageInfo, index) => {
        const level = pageInfo.level;
        
        if (level > currentLevel) {
          // Going deeper - open new nested lists
          for (let i = currentLevel; i < level; i++) {
            tocHtml += '<ul>';
            levelStack.push(i + 1);
          }
        } else if (level < currentLevel) {
          // Going up - close nested lists
          for (let i = currentLevel; i > level; i--) {
            tocHtml += '</ul>';
            levelStack.pop();
          }
        }
        
        tocHtml += `<li class="level-${level}">
          <a href="#page-${index}">${pageInfo.title}</a>
        </li>`;
        
        currentLevel = level;
      });
      
      // Close any remaining open lists
      while (levelStack.length > 1) {
        tocHtml += '</ul>';
        levelStack.pop();
      }
      
      tocHtml += '</ul>';
      return tocHtml;
    }
    
    const combinedHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <title>${websiteTitle}</title>
      <style>
        @page {
          size: A4;
          margin: 15mm;
        }
        
        body {
          font-family: "Tiempos", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          line-height: 1.65;
          color: #0E0E0E;
          margin: 0;
          padding: 0;
          font-size: 16px;
          background: #FDFDF7;
        }
        
        /* Preserve original website styling */
        .preserved-toc {
          background: #f8f9fa;
          border: 1px solid #e9ecef;
          border-radius: 8px;
          padding: 20px;
          margin: 20px 0;
          page-break-inside: avoid;
        }
        
        .preserved-toc h1, .preserved-toc h2, .preserved-toc h3 {
          margin-top: 0;
          color: #495057;
          font-weight: 600;
        }
        
        .preserved-toc ul {
          margin: 8px 0;
          padding-left: 20px;
          list-style: none;
        }
        
        .preserved-toc li {
          margin: 6px 0;
          line-height: 1.5;
        }
        
        .preserved-toc a {
          color: #4285f4;
          text-decoration: none;
          font-weight: 500;
          transition: color 0.2s ease;
        }
        
        .preserved-toc a:hover {
          color: #1a73e8;
          text-decoration: underline;
        }
        
        /* Nested TOC levels with different indentation */
        .preserved-toc ul ul {
          padding-left: 24px;
          border-left: 2px solid #e8f0fe;
          margin-left: 8px;
        }
        
        .preserved-toc ul ul ul {
          padding-left: 20px;
          border-left: 1px solid #e8f0fe;
        }
        
        .cover {
          text-align: center;
          padding: 100px 0;
          page-break-after: always;
        }
        
        .cover h1 {
          font-size: 3em;
          margin-bottom: 20px;
          color: #2c3e50;
        }
        
        .cover p {
          font-size: 1.2em;
          color: #666;
        }
        
        .toc {
          page-break-after: always;
          background: #f8f9fa;
          border-radius: 8px;
          padding: 30px;
          margin: 20px 0;
        }
        
        .toc h2 {
          color: #2c3e50;
          border-bottom: 2px solid #4285f4;
          padding-bottom: 15px;
          margin-bottom: 25px;
          font-size: 2em;
          font-weight: 600;
        }
        
        .toc ul {
          list-style: none;
          padding: 0;
          margin: 0;
        }
        
        .toc > ul {
          padding-left: 0;
        }
        
        .toc ul ul {
          padding-left: 24px;
          margin-top: 8px;
          margin-bottom: 8px;
          border-left: 2px solid #e8f0fe;
          margin-left: 8px;
        }
        
        .toc ul ul ul {
          padding-left: 20px;
          border-left: 1px solid #e8f0fe;
        }
        
        .toc ul ul ul ul {
          padding-left: 18px;
        }
        
        .toc li {
          margin: 8px 0;
          line-height: 1.6;
        }
        
        .toc .level-1 {
          margin: 12px 0;
        }
        
        .toc .level-2 {
          margin: 8px 0;
        }
        
        .toc .level-3 {
          margin: 6px 0;
        }
        
        .toc .level-4 {
          margin: 4px 0;
        }
        
        .toc a {
          color: #4285f4;
          text-decoration: none;
          display: block;
          padding: 3px 0;
          font-weight: 500;
          transition: color 0.2s ease;
        }
        
        .toc a:hover {
          color: #1a73e8;
          text-decoration: underline;
        }
        
        .toc .level-1 > a {
          font-weight: 600;
          font-size: 1.1em;
          color: #4285f4;
          margin: 8px 0;
        }
        
        .toc .level-2 > a {
          font-weight: 500;
          font-size: 1em;
          color: #4285f4;
          margin: 6px 0;
        }
        
        .toc .level-3 > a {
          font-weight: 400;
          font-size: 0.95em;
          color: #4285f4;
          margin: 4px 0;
        }
        
        .toc .level-4 > a {
          font-weight: 400;
          font-size: 0.9em;
          color: #4285f4;
          margin: 3px 0;
        }
        
        .chapter {
          page-break-before: always;
          margin-bottom: 40px;
        }
        
        .chapter-title {
          color: #2c3e50;
          border-bottom: 3px solid #3498db;
          padding-bottom: 10px;
          margin-bottom: 30px;
        }
        
        .chapter-title.level-1 { 
          font-size: 2.8em; 
          color: #2c3e50;
          margin-left: 0;
          margin-bottom: 40px;
        }
        .chapter-title.level-2 { 
          font-size: 2.2em; 
          color: #34495e;
          margin-left: 0;
          margin-bottom: 30px;
        }
        .chapter-title.level-3 { 
          font-size: 1.8em; 
          color: #566573;
          margin-left: 0;
          margin-bottom: 25px;
        }
        .chapter-title.level-4 { 
          font-size: 1.5em; 
          color: #717d7e;
          margin-left: 0;
          margin-bottom: 20px;
        }
        
        h1, h2, h3, h4, h5, h6 {
          font-family: "Styrene Display", -apple-system, BlinkMacSystemFont, sans-serif;
          color: #0E0E0E;
          margin-top: 2.5rem;
          margin-bottom: 1rem;
          font-weight: 600;
          letter-spacing: -0.025em;
        }
        
        /* Preserve original content styling */
        .chapter-content h1 { font-size: 2.5em; }
        .chapter-content h2 { font-size: 2em; }
        .chapter-content h3 { font-size: 1.7em; }
        .chapter-content h4 { font-size: 1.4em; }
        .chapter-content h5 { font-size: 1.2em; }
        .chapter-content h6 { font-size: 1.1em; }
        
        p {
          margin-bottom: 16px;
          line-height: 1.7;
        }
        
        /* Code styling to match documentation sites */
        pre, code {
          font-family: 'SF Mono', 'Monaco', 'Cascadia Code', 'Roboto Mono', 'Courier New', monospace;
          font-size: 14px;
          line-height: 1.45;
        }
        
        code {
          background: rgba(0, 0, 0, 0.05);
          border: 1px solid rgba(0, 0, 0, 0.1);
          padding: 0.2em 0.4em;
          border-radius: 6px;
          font-weight: 400;
        }
        
        pre {
          background: #f8f9fa;
          border: 1px solid #e9ecef;
          border-radius: 8px;
          padding: 1.5rem;
          margin: 1.5rem 0;
          overflow-x: auto;
          page-break-inside: avoid;
          position: relative;
        }
        
        pre code {
          background: none;
          border: none;
          padding: 0;
          border-radius: 0;
          font-size: inherit;
        }
        
        /* Copy button styling for code blocks */
        pre::before {
          content: "Copy";
          position: absolute;
          top: 0.75rem;
          right: 0.75rem;
          background: rgba(0, 0, 0, 0.1);
          padding: 0.25rem 0.5rem;
          border-radius: 4px;
          font-size: 12px;
          color: #666;
          font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        }
        
        /* Syntax highlighting approximation */
        .token.comment { color: #6f7676; font-style: italic; }
        .token.string { color: #032f62; }
        .token.keyword { color: #d73a49; font-weight: 600; }
        .token.function { color: #6f42c1; }
        .token.number { color: #005cc5; }
        .token.operator { color: #d73a49; }
        .token.punctuation { color: #24292e; }
        
        /* Lists styling */
        ul, ol {
          margin: 16px 0;
          padding-left: 30px;
        }
        
        li {
          margin: 8px 0;
          line-height: 1.6;
        }
        
        /* Tables */
        table {
          border-collapse: collapse;
          width: 100%;
          margin: 20px 0;
          border: 1px solid #e1e4e8;
        }
        
        th, td {
          border: 1px solid #e1e4e8;
          padding: 12px;
          text-align: left;
        }
        
        th {
          background-color: #f6f8fa;
          font-weight: 600;
        }
        
        /* Alert/Warning boxes */
        .alert, .warning, .note, .tip {
          border-left: 4px solid #0366d6;
          background: #f1f8ff;
          padding: 16px;
          margin: 16px 0;
          border-radius: 4px;
        }
        
        .warning {
          border-left-color: #f66a0a;
          background: #fff8f2;
        }
        
        .note {
          border-left-color: #28a745;
          background: #f1f8ff;
        }
        
        /* Links */
        a {
          color: #0366d6;
          text-decoration: none;
        }
        
        a:hover {
          text-decoration: underline;
        }
        
        /* TOC links have higher specificity */
        .toc a, .preserved-toc a {
          color: #4285f4 !important;
          text-decoration: none;
        }
        
        .toc a:hover, .preserved-toc a:hover {
          color: #1a73e8 !important;
          text-decoration: underline;
        }
        
        /* Preserve spacing and layout */
        .chapter-content > * {
          max-width: 100%;
        }
        
        /* Images */
        img {
          max-width: 100%;
          height: auto;
          margin: 16px 0;
          border: 1px solid #e1e4e8;
          border-radius: 4px;
        }
        
        blockquote {
          border-left: 4px solid #D4A27F;
          background: rgba(212, 162, 127, 0.1);
          margin: 1.5rem 0;
          padding: 1rem 1.5rem;
          border-radius: 0 8px 8px 0;
          font-style: normal;
        }
        
        img {
          max-width: 100%;
          height: auto;
          page-break-inside: avoid;
        }
        
        table {
          border-collapse: collapse;
          width: 100%;
          margin: 20px 0;
        }
        
        th, td {
          border: 1px solid #ddd;
          padding: 8px;
          text-align: left;
        }
        
        th {
          background-color: #f2f2f2;
          font-weight: bold;
        }
      </style>
    </head>
    <body>
      <!-- Cover Page -->
      <div class="cover">
        <h1>${websiteTitle}</h1>
        <p>Complete Documentation</p>
        <p>Generated on ${new Date().toLocaleDateString()}</p>
        <p>Total Pages: ${pagesWithContent.length}</p>
      </div>
      
      <!-- Table of Contents -->
      <div class="toc">
        <h2>Table of Contents</h2>
        ${generateNestedTOC(pagesWithContent)}
      </div>
      
      <!-- Content Pages -->
      ${pagesWithContent.map((page, index) => `
        <div class="chapter" id="page-${index}">
          <h1 class="chapter-title level-${page.level}">${page.title}</h1>
          <div class="chapter-content">
            ${page.content}
          </div>
        </div>
      `).join('')}
    </body>
    </html>
    `;

    // Step 4: Generate PDF from combined HTML
    console.log('Generating final PDF...');
    await updateProgress('finalizing', 95, 'Creating final PDF file...');
    
    const pdfPage = await browser.newPage();
    pdfPage.setDefaultTimeout(0);
    await pdfPage.setContent(combinedHtml, { waitUntil: 'networkidle2', timeout: 0 });
    
    const pdfBuffer = await pdfPage.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      margin: {
        top: '15mm',
        right: '15mm',
        bottom: '20mm',
        left: '15mm',
      },
      displayHeaderFooter: true,
      headerTemplate: `<div style="font-size: 9px; margin: auto; color: #666; width: 100%; text-align: center;">
        ${websiteTitle}
      </div>`,
      footerTemplate: `<div style="font-size: 9px; margin: auto; color: #666; width: 100%; text-align: center;">
        Page <span class="pageNumber"></span> of <span class="totalPages"></span>
      </div>`,
      scale: 0.8, // Slightly smaller scale to fit more content
      timeout: 0
    });

    await browser.close();

    await updateProgress('completed', 100, 'PDF generation completed successfully!', { completed: true });

    const safeTitle = websiteTitle
      .replace(/[^a-zA-Z0-9\s\-_]/g, '')
      .replace(/\s+/g, '-')
      .substring(0, 50);

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeTitle}-Complete.pdf"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    });

  } catch (error: unknown) {
    console.error('Complete website PDF generation error:', error);
    
    // Update progress with error
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
    try {
      if (requestBody?.sessionId) {
        await fetch(`${req.nextUrl.origin}/api/progress`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            sessionId: requestBody.sessionId, 
            stage: 'error', 
            progress: 0, 
            message: `Error: ${errorMessage}`,
            error: errorMessage
          })
        });
      }
    } catch (progressError) {
      console.error('Failed to update error progress:', progressError);
    }
    
    // Detailed error logging
    if (error instanceof Error) {
      console.error('Error name:', error.name);
      console.error('Error message:', error.message);
      console.error('Error stack:', error.stack);
    }
    
    if (browser) {
      try {
        await browser.close();
      } catch (closeError) {
        console.error('Error closing browser:', closeError);
      }
    }
    
    return NextResponse.json(
      { 
        error: 'Failed to generate complete website PDF', 
        details: error instanceof Error ? error.message : 'Unknown error',
        type: error instanceof Error ? error.name : 'UnknownError'
      }, 
      { status: 500 }
    );
  }
}