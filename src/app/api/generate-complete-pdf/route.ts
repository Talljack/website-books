import { NextRequest, NextResponse } from 'next/server';
import puppeteer from 'puppeteer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface PageInfo {
  title: string;
  url: string;
  level: number;
  content?: string;
  children?: PageInfo[];
}

export async function POST(req: NextRequest) {
  let browser;
  
  try {
    const { url: baseUrl } = await req.json();

    if (!baseUrl) {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    console.log('Generating complete website PDF for:', baseUrl);

    // Launch browser
    browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu'
      ]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 800 });

    // Step 1: Extract navigation structure with better depth handling
    console.log('Extracting navigation structure...');
    await page.goto(baseUrl, { waitUntil: 'networkidle2', timeout: 30000 });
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

    const navigationStructure = await page.evaluate((baseUrl) => {
      const pages: PageInfo[] = [];
      const visitedUrls = new Set<string>();
      const baseUrlObj = new URL(baseUrl);
      
      // Enhanced navigation selectors
      const navSelectors = [
        'nav[role="navigation"]',
        '.sidebar',
        '.navigation',
        '[class*="nav"]',
        '[class*="sidebar"]',
        '[class*="menu"]',
        '[data-testid*="nav"]',
        '.docs-nav',
        '.doc-nav'
      ];
      
      let navContainer = null;
      for (const selector of navSelectors) {
        navContainer = document.querySelector(selector);
        if (navContainer && navContainer.querySelectorAll('a[href]').length > 5) {
          break;
        }
      }
      
      // Fallback: find container with most internal links
      if (!navContainer) {
        const containers = document.querySelectorAll('div, aside, section');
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
          
          if (internalLinkCount > maxLinks) {
            maxLinks = internalLinkCount;
            navContainer = container;
          }
        }
      }
      
      if (!navContainer) return pages;
      
      console.log('Found navigation container:', navContainer.className);
      
      // Enhanced link extraction with proper hierarchical structure
      function extractLinksRecursively(container: Element, level = 1): void {
        // Find all navigation list items, including both visible and recently expanded ones
        const listItems = container.querySelectorAll('li');
        
        listItems.forEach(listItem => {
          // Get the direct link in this list item
          const directLink = listItem.querySelector(':scope > a');
          if (directLink) {
            const href = directLink.getAttribute('href');
            if (href) {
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
              
              if (linkUrl.pathname === new URL(baseUrl).pathname && linkUrl.hash) return;
              
              const title = directLink.textContent?.trim() || `Page ${pages.length + 1}`;
              if (title.length < 2 || title.toLowerCase().includes('skip to')) return;
              
              // Determine level based on the link's class and position
              let itemLevel = 1;
              
              // Check if this is a main navigation item (has font-bold class)
              if (directLink.classList.contains('font-bold')) {
                itemLevel = 1;
              } else if (directLink.classList.contains('text-secondary') || 
                        directLink.classList.contains('text-sm')) {
                // This is a sub-item
                itemLevel = 2;
              } else {
                // Fallback: calculate based on nesting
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
        let current = element;
        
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
      extractLinksRecursively(navContainer, 1);
      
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
    }, baseUrl);

    // Step 2: Extract content from each page with parallel processing
    console.log('Extracting content from each page...');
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
        const pageInstance = await browser.newPage();
        pageInstance.setDefaultTimeout(20000); // Increase timeout for complete extraction
        
        try {
          await pageInstance.goto(pageInfo.url, { 
            waitUntil: 'networkidle2', // Wait for full loading for complete content
            timeout: 20000 
          });
          
          // Wait longer for dynamic content to fully load
          await new Promise(resolve => setTimeout(resolve, 3000));
          
          const content = await pageInstance.evaluate(() => {
            // Remove navigation and other unnecessary elements
            const selectorsToRemove = [
              'nav', 'header', 'footer', '.sidebar', '.navigation', 
              '.breadcrumb', '.social-share', '.ad', '.advertisement',
              '[class*="nav"]', '[role="navigation"]', '.toc'
            ];
            
            selectorsToRemove.forEach(selector => {
              const elements = document.querySelectorAll(selector);
              elements.forEach(el => el.remove());
            });
            
            // Find main content with better selectors
            const contentSelectors = [
              'main', '[role="main"]', '.main-content', '.content', 
              '.article', 'article', '.post-content', '.entry-content',
              '.doc-content', '.docs-content', '[class*="content"]'
            ];
            
            let mainContent = null;
            for (const selector of contentSelectors) {
              mainContent = document.querySelector(selector);
              if (mainContent && mainContent.textContent && mainContent.textContent.trim().length > 100) {
                break;
              }
            }
            
            if (!mainContent) {
              // Fallback: look for the largest text container
              const allDivs = document.querySelectorAll('div');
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
            
            return mainContent?.innerHTML || '';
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
      
      // Brief pause between batches to avoid overwhelming the server
      if (i + batchSize < maxPages) {
        await new Promise(resolve => setTimeout(resolve, 1000)); // Increase pause for stability
      }
    }

    // Step 3: Generate combined HTML for PDF
    const websiteTitle = await page.evaluate(() => document.title || 'Website Documentation');
    
    // Function to generate nested table of contents
    function generateNestedTOC(pages: PageInfo[]): string {
      let tocHtml = '<ul>';
      let currentLevel = 1;
      let levelStack: number[] = [1];
      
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
          margin: 20mm;
        }
        
        body {
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          line-height: 1.6;
          color: #333;
          margin: 0;
          padding: 0;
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
        }
        
        .toc h2 {
          color: #2c3e50;
          border-bottom: 2px solid #3498db;
          padding-bottom: 10px;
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
          padding-left: 30px;
          margin-top: 8px;
          margin-bottom: 8px;
        }
        
        .toc ul ul ul {
          padding-left: 50px;
        }
        
        .toc ul ul ul ul {
          padding-left: 70px;
        }
        
        .toc li {
          margin: 12px 0;
          line-height: 1.6;
        }
        
        .toc .level-1 {
          margin: 15px 0;
        }
        
        .toc .level-2 {
          margin: 8px 0;
        }
        
        .toc .level-3 {
          margin: 5px 0;
        }
        
        .toc .level-4 {
          margin: 3px 0;
        }
        
        .toc a {
          color: #2c3e50;
          text-decoration: none;
          display: block;
          padding: 2px 0;
        }
        
        .toc a:hover {
          color: #3498db;
        }
        
        .toc .level-1 > a {
          font-weight: bold;
          font-size: 1.3em;
          color: #2c3e50;
          margin: 10px 0;
        }
        
        .toc .level-2 > a {
          font-weight: 500;
          font-size: 1em;
          color: #555;
          margin: 6px 0;
        }
        
        .toc .level-3 > a {
          font-weight: normal;
          font-size: 0.9em;
          color: #777;
          margin: 4px 0;
        }
        
        .toc .level-4 > a {
          font-weight: normal;
          font-size: 0.85em;
          color: #888;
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
          color: #2c3e50;
          margin-top: 30px;
          margin-bottom: 15px;
        }
        
        p {
          margin-bottom: 15px;
          text-align: justify;
        }
        
        pre, code {
          background: #f8f9fa;
          border: 1px solid #e9ecef;
          border-radius: 4px;
          font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace;
        }
        
        pre {
          padding: 15px;
          margin: 20px 0;
          overflow-x: auto;
          page-break-inside: avoid;
        }
        
        code {
          padding: 2px 4px;
          font-size: 0.9em;
        }
        
        blockquote {
          border-left: 4px solid #3498db;
          margin: 20px 0;
          padding-left: 20px;
          font-style: italic;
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
    
    const pdfPage = await browser.newPage();
    await pdfPage.setContent(combinedHtml, { waitUntil: 'networkidle2' });
    
    const pdfBuffer = await pdfPage.pdf({
      format: 'A4',
      printBackground: true,
      margin: {
        top: '20px',
        right: '20px',
        bottom: '30px',
        left: '20px',
      },
      displayHeaderFooter: true,
      headerTemplate: `<div style="font-size: 10px; margin: auto; color: #666;">
        ${websiteTitle}
      </div>`,
      footerTemplate: `<div style="font-size: 10px; margin: auto; color: #666;">
        Page <span class="pageNumber"></span> of <span class="totalPages"></span>
      </div>`
    });

    await browser.close();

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
    
    if (browser) {
      await browser.close();
    }
    
    return NextResponse.json(
      { error: 'Failed to generate complete website PDF', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}