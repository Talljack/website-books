import { NextRequest, NextResponse } from 'next/server';
import puppeteer from 'puppeteer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const updateProgress = async (sessionId: string | null, stage: string, progress: number, message: string) => {
  if (!sessionId) return;
  
  try {
    await fetch(`${process.env.NEXTAUTH_URL || 'http://localhost:3000'}/api/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, stage, progress, message })
    });
  } catch (error) {
    console.error('Failed to update progress:', error);
  }
};

export async function POST(req: NextRequest) {
  let browser;
  let sessionId: string | null = null;
  
  try {
    const { url, sessionId: requestSessionId } = await req.json();
    sessionId = requestSessionId;

    if (!url) {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      return NextResponse.json({ error: 'Invalid URL format' }, { status: 400 });
    }

    console.log('Generating PDF for URL:', url);

    // Update progress: Starting
    await updateProgress(sessionId, 'initializing', 10, 'Initializing PDF generation...');

    // Launch Puppeteer browser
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
    
    // Update progress: Opening page
    await updateProgress(sessionId, 'extracting', 30, 'Loading website content...');
    
    // Set viewport for better rendering
    await page.setViewport({ width: 1200, height: 800 });
    page.setDefaultTimeout(0);
    
    // Navigate to the URL
    await page.goto(url, { 
      waitUntil: 'networkidle2',
      timeout: 0
    });

    // Wait a bit more for any dynamic content to load
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Update progress: Processing content
    await updateProgress(sessionId, 'processing', 60, 'Processing page content...');

    // Get page title for filename before modifications
    const title = await page.title() || 'website';
    
    // Remove unnecessary elements for PDF and improve styling
    await page.evaluate(() => {
      // Remove navigation, headers, footers, ads, etc.
      const selectorsToRemove = [
        'nav:not(main nav)', 
        'header:not(main header)', 
        'footer', 
        '.navigation', 
        '.navbar', 
        '.sidebar', 
        '.ad', 
        '.advertisement',
        '.social-share',
        '.cookie-banner',
        '.newsletter-signup',
        '[role="banner"]:not(main [role="banner"])',
        '[role="navigation"]:not(main [role="navigation"])',
        '[role="complementary"]',
        '.share-buttons',
        '.social-links',
        '.comments-section',
        '#comments'
      ];

      selectorsToRemove.forEach(selector => {
        const elements = document.querySelectorAll(selector);
        elements.forEach(el => el.remove());
      });

      // Improve readability for print
      const style = document.createElement('style');
      style.textContent = `
        @media print {
          body {
            background: white !important;
            color: black !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
            line-height: 1.6 !important;
            margin: 0 !important;
            padding: 20px !important;
          }
          
          h1, h2, h3, h4, h5, h6 {
            color: #333 !important;
            page-break-after: avoid !important;
            margin-top: 1.5em !important;
            margin-bottom: 0.5em !important;
          }
          
          p {
            margin-bottom: 1em !important;
            orphans: 3 !important;
            widows: 3 !important;
          }
          
          pre, code {
            background: #f5f5f5 !important;
            border: 1px solid #ddd !important;
            padding: 0.5em !important;
            border-radius: 4px !important;
            font-family: 'Monaco', 'Menlo', 'Ubuntu Mono', monospace !important;
            font-size: 0.9em !important;
            page-break-inside: avoid !important;
          }
          
          pre {
            white-space: pre-wrap !important;
            word-wrap: break-word !important;
            margin: 1em 0 !important;
            padding: 1em !important;
          }
          
          blockquote {
            border-left: 4px solid #ddd !important;
            margin: 1em 0 !important;
            padding-left: 1em !important;
            font-style: italic !important;
          }
          
          img {
            max-width: 100% !important;
            height: auto !important;
            page-break-inside: avoid !important;
          }
          
          table {
            border-collapse: collapse !important;
            width: 100% !important;
            margin: 1em 0 !important;
          }
          
          th, td {
            border: 1px solid #ddd !important;
            padding: 8px !important;
            text-align: left !important;
          }
          
          th {
            background-color: #f5f5f5 !important;
            font-weight: bold !important;
          }
          
          a {
            color: #0066cc !important;
            text-decoration: underline !important;
          }
          
          ul, ol {
            margin: 1em 0 !important;
            padding-left: 2em !important;
          }
          
          li {
            margin-bottom: 0.5em !important;
          }
        }
      `;
      document.head.appendChild(style);
    });

    // Update progress: Generating PDF
    await updateProgress(sessionId, 'generating', 80, 'Generating PDF document...');

    // Generate PDF
    const pdfBuffer = await page.pdf({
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
        <span class="title"></span>
      </div>`,
      footerTemplate: `<div style="font-size: 10px; margin: auto; color: #666;">
        Page <span class="pageNumber"></span> of <span class="totalPages"></span>
      </div>`
    });

    await browser.close();

    // Update progress: Completed
    await updateProgress(sessionId, 'completed', 100, 'PDF generation completed!');

    const safeTitle = title
      .replace(/[^a-zA-Z0-9\s\-_]/g, '')
      .replace(/\s+/g, '-')
      .substring(0, 50);

    // Return PDF
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeTitle}.pdf"`,
        'Content-Length': pdfBuffer.length.toString(),
      },
    });

  } catch (error: unknown) {
    console.error('PDF generation error:', error);
    
    // Update progress: Error
    await updateProgress(sessionId, 'error', 0, `Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    
    if (browser) {
      await browser.close();
    }
    
    return NextResponse.json(
      { error: 'Failed to generate PDF', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}