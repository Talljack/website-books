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
            background: #FDFDF7 !important;
            color: #0E0E0E !important;
            font-family: "Tiempos", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
            line-height: 1.65 !important;
            margin: 0 !important;
            padding: 24px !important;
            font-size: 16px !important;
          }
          
          h1, h2, h3, h4, h5, h6 {
            font-family: "Styrene Display", -apple-system, BlinkMacSystemFont, sans-serif !important;
            color: #0E0E0E !important;
            page-break-after: avoid !important;
            margin-top: 2.5rem !important;
            margin-bottom: 1rem !important;
            font-weight: 600 !important;
            letter-spacing: -0.025em !important;
          }
          
          h1 { font-size: 2.5rem !important; margin-top: 0 !important; }
          h2 { font-size: 2rem !important; }
          h3 { font-size: 1.5rem !important; }
          h4 { font-size: 1.25rem !important; }
          h5 { font-size: 1.125rem !important; }
          h6 { font-size: 1rem !important; }
          
          p {
            margin-bottom: 1.25rem !important;
            orphans: 3 !important;
            widows: 3 !important;
            line-height: 1.75 !important;
          }
          
          /* Enhanced code styling to match Anthropic docs */
          pre, code {
            font-family: 'SF Mono', 'Monaco', 'Cascadia Code', 'Roboto Mono', 'Courier New', monospace !important;
            font-size: 14px !important;
            line-height: 1.45 !important;
          }
          
          code {
            background: rgba(0, 0, 0, 0.05) !important;
            border: 1px solid rgba(0, 0, 0, 0.1) !important;
            padding: 0.2em 0.4em !important;
            border-radius: 6px !important;
            font-weight: 400 !important;
          }
          
          pre {
            background: #f8f9fa !important;
            border: 1px solid #e9ecef !important;
            border-radius: 8px !important;
            padding: 1.5rem !important;
            margin: 1.5rem 0 !important;
            overflow-x: auto !important;
            page-break-inside: avoid !important;
            position: relative !important;
          }
          
          pre code {
            background: none !important;
            border: none !important;
            padding: 0 !important;
            border-radius: 0 !important;
            font-size: inherit !important;
          }
          
          /* Copy button styling for code blocks */
          pre::before {
            content: "Copy" !important;
            position: absolute !important;
            top: 0.75rem !important;
            right: 0.75rem !important;
            background: rgba(0, 0, 0, 0.1) !important;
            padding: 0.25rem 0.5rem !important;
            border-radius: 4px !important;
            font-size: 12px !important;
            color: #666 !important;
            font-family: -apple-system, BlinkMacSystemFont, sans-serif !important;
          }
          
          /* Syntax highlighting approximation */
          .token.comment { color: #6f7676 !important; font-style: italic !important; }
          .token.string { color: #032f62 !important; }
          .token.keyword { color: #d73a49 !important; font-weight: 600 !important; }
          .token.function { color: #6f42c1 !important; }
          .token.number { color: #005cc5 !important; }
          .token.operator { color: #d73a49 !important; }
          .token.punctuation { color: #24292e !important; }
          
          blockquote {
            border-left: 4px solid #D4A27F !important;
            background: rgba(212, 162, 127, 0.1) !important;
            margin: 1.5rem 0 !important;
            padding: 1rem 1.5rem !important;
            border-radius: 0 8px 8px 0 !important;
            font-style: normal !important;
          }
          
          /* Alert boxes styling */
          .note, .warning, .tip, .danger {
            border-radius: 8px !important;
            padding: 1rem 1.5rem !important;
            margin: 1.5rem 0 !important;
            border-left: 4px solid !important;
            page-break-inside: avoid !important;
          }
          
          .note {
            background: rgba(13, 148, 136, 0.1) !important;
            border-left-color: #0d9488 !important;
          }
          
          .warning {
            background: rgba(245, 158, 11, 0.1) !important;
            border-left-color: #f59e0b !important;
          }
          
          .tip {
            background: rgba(16, 185, 129, 0.1) !important;
            border-left-color: #10b981 !important;
          }
          
          .danger {
            background: rgba(239, 68, 68, 0.1) !important;
            border-left-color: #ef4444 !important;
          }
          
          img {
            max-width: 100% !important;
            height: auto !important;
            page-break-inside: avoid !important;
            border-radius: 8px !important;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1) !important;
            margin: 1.5rem 0 !important;
          }
          
          table {
            border-collapse: collapse !important;
            width: 100% !important;
            margin: 1.5rem 0 !important;
            border-radius: 8px !important;
            overflow: hidden !important;
            border: 1px solid #e5e7eb !important;
          }
          
          th, td {
            border: 1px solid #e5e7eb !important;
            padding: 0.75rem 1rem !important;
            text-align: left !important;
            vertical-align: top !important;
          }
          
          th {
            background-color: #f9fafb !important;
            font-weight: 600 !important;
            font-size: 14px !important;
            color: #374151 !important;
          }
          
          tr:nth-child(even) {
            background-color: rgba(0, 0, 0, 0.02) !important;
          }
          
          a {
            color: #4f46e5 !important;
            text-decoration: none !important;
            font-weight: 500 !important;
          }
          
          a:hover {
            text-decoration: underline !important;
          }
          
          ul, ol {
            margin: 1.25rem 0 !important;
            padding-left: 1.75rem !important;
          }
          
          li {
            margin-bottom: 0.75rem !important;
            line-height: 1.75 !important;
          }
          
          /* Nested list styling */
          ul ul, ol ol, ul ol, ol ul {
            margin: 0.5rem 0 !important;
          }
          
          /* Step-by-step guides */
          ol > li {
            position: relative !important;
            padding-left: 0.5rem !important;
          }
          
          /* Checkbox lists */
          li input[type="checkbox"] {
            margin-right: 0.5rem !important;
          }
          
          /* Navigation breadcrumbs */
          .breadcrumb {
            font-size: 14px !important;
            color: #6b7280 !important;
            margin-bottom: 2rem !important;
          }
          
          .breadcrumb a {
            color: #6b7280 !important;
            text-decoration: none !important;
          }
          
          .breadcrumb a:hover {
            color: #4f46e5 !important;
          }
          
          /* Table of contents styling */
          .table-of-contents {
            background: rgba(0, 0, 0, 0.02) !important;
            border: 1px solid rgba(0, 0, 0, 0.1) !important;
            border-radius: 8px !important;
            padding: 1.5rem !important;
            margin: 2rem 0 !important;
          }
          
          .table-of-contents ul {
            margin: 0 !important;
            padding-left: 1rem !important;
          }
          
          .table-of-contents li {
            margin-bottom: 0.5rem !important;
          }
          
          .table-of-contents a {
            color: #374151 !important;
            font-weight: 500 !important;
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