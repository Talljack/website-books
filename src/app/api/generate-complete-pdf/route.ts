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

    // Step 1: Extract navigation structure
    console.log('Extracting navigation structure...');
    await page.goto(baseUrl, { waitUntil: 'networkidle2', timeout: 30000 });
    await new Promise(resolve => setTimeout(resolve, 2000));

    const navigationStructure = await page.evaluate((baseUrl) => {
      const pages: PageInfo[] = [];
      
      // Find navigation container (adapt selectors based on website)
      const navSelectors = [
        'nav[role="navigation"]',
        '.sidebar',
        '.navigation',
        '[class*="nav"]',
        '[class*="sidebar"]',
        '[class*="menu"]'
      ];
      
      let navContainer = null;
      for (const selector of navSelectors) {
        navContainer = document.querySelector(selector);
        if (navContainer) break;
      }
      
      if (!navContainer) {
        // Fallback: look for any container with many links
        const containers = document.querySelectorAll('div, aside, section');
        for (const container of containers) {
          const links = container.querySelectorAll('a[href]');
          if (links.length > 5) {
            navContainer = container;
            break;
          }
        }
      }
      
      if (!navContainer) return pages;
      
      // Extract all navigation links
      const links = navContainer.querySelectorAll('a[href]');
      const baseUrlObj = new URL(baseUrl);
      const visitedUrls = new Set();
      
      links.forEach((link, index) => {
        const href = link.getAttribute('href');
        if (!href) return;
        
        let fullUrl;
        try {
          fullUrl = new URL(href, baseUrl).href;
        } catch {
          return;
        }
        
        // Only include links from the same domain
        const linkUrl = new URL(fullUrl);
        if (linkUrl.hostname !== baseUrlObj.hostname) return;
        
        // Avoid duplicates
        if (visitedUrls.has(fullUrl)) return;
        visitedUrls.add(fullUrl);
        
        // Determine level based on DOM hierarchy or class names
        let level = 1;
        const parent = link.closest('[class*="level"], [data-level], .indent, .nested');
        if (parent) {
          const classList = parent.className;
          if (classList.includes('level-2') || classList.includes('indent-2')) level = 2;
          else if (classList.includes('level-3') || classList.includes('indent-3')) level = 3;
        }
        
        // Check nesting level by counting parent elements
        let current = link.parentElement;
        let nestLevel = 0;
        while (current && current !== navContainer && nestLevel < 5) {
          if (current.tagName === 'UL' || current.tagName === 'OL') {
            nestLevel++;
          }
          current = current.parentElement;
        }
        level = Math.max(level, nestLevel);
        
        const title = link.textContent?.trim() || `Page ${index + 1}`;
        
        pages.push({
          title,
          url: fullUrl,
          level: Math.min(level, 3) // Limit to 3 levels
        });
      });
      
      return pages;
    }, baseUrl);

    console.log(`Found ${navigationStructure.length} pages to process`);

    if (navigationStructure.length === 0) {
      return NextResponse.json({ error: 'No navigation pages found' }, { status: 400 });
    }

    // Step 2: Extract content from each page
    console.log('Extracting content from each page...');
    const pagesWithContent: PageInfo[] = [];
    
    for (let i = 0; i < Math.min(navigationStructure.length, 20); i++) { // Limit to 20 pages for now
      const pageInfo = navigationStructure[i];
      console.log(`Processing page ${i + 1}/${navigationStructure.length}: ${pageInfo.title}`);
      
      try {
        await page.goto(pageInfo.url, { waitUntil: 'networkidle2', timeout: 20000 });
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        const content = await page.evaluate(() => {
          // Remove navigation and other unnecessary elements
          const selectorsToRemove = [
            'nav', 'header', 'footer', '.sidebar', '.navigation', 
            '.breadcrumb', '.social-share', '.ad', '.advertisement'
          ];
          
          selectorsToRemove.forEach(selector => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(el => el.remove());
          });
          
          // Find main content
          const contentSelectors = [
            'main', '[role="main"]', '.content', '.main-content', 
            '.article', 'article', '.post-content', '.entry-content'
          ];
          
          let mainContent = null;
          for (const selector of contentSelectors) {
            mainContent = document.querySelector(selector);
            if (mainContent) break;
          }
          
          if (!mainContent) {
            mainContent = document.body;
          }
          
          return mainContent?.innerHTML || '';
        });
        
        pagesWithContent.push({
          ...pageInfo,
          content
        });
        
      } catch (error) {
        console.error(`Error processing page ${pageInfo.title}:`, error);
        pagesWithContent.push({
          ...pageInfo,
          content: `<p>Error loading content for ${pageInfo.title}</p>`
        });
      }
    }

    // Step 3: Generate combined HTML for PDF
    const websiteTitle = await page.evaluate(() => document.title || 'Website Documentation');
    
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
        }
        
        .toc li {
          margin: 5px 0;
          padding-left: ${20}px;
        }
        
        .toc .level-2 { padding-left: 40px; }
        .toc .level-3 { padding-left: 60px; }
        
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
        
        .chapter-title.level-1 { font-size: 2.5em; }
        .chapter-title.level-2 { font-size: 2em; margin-left: 20px; }
        .chapter-title.level-3 { font-size: 1.5em; margin-left: 40px; }
        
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
        <ul>
          ${pagesWithContent.map((page, index) => 
            `<li class="level-${page.level}">
              <a href="#page-${index}">${page.title}</a>
            </li>`
          ).join('')}
        </ul>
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