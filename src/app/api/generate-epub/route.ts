import { NextRequest, NextResponse } from 'next/server';
import { readFile, unlink } from 'fs/promises';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ExtractedContent {
  title: string;
  content: string;
  author?: string;
  description?: string;
}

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
  let sessionId: string | null = null;
  
  try {
    const { content, sessionId: requestSessionId }: { url: string; content: ExtractedContent; sessionId: string } = await req.json();
    sessionId = requestSessionId;

    if (!content || !content.title || !content.content) {
      return NextResponse.json({ error: 'Content data is required' }, { status: 400 });
    }

    // Update progress: Starting
    await updateProgress(sessionId, 'initializing', 10, 'Initializing EPUB generation...');

    // Generate unique filename with proper string path
    const timestamp = Date.now();
    const tempFilePath = `/tmp/book-${timestamp}.epub`;
    
    // Ensure path is a proper string
    console.log('Temp file path type:', typeof tempFilePath);
    console.log('Temp file path value:', tempFilePath);

    // Update progress: Processing content
    await updateProgress(sessionId, 'processing', 30, 'Processing content for EPUB...');

    // Clean and prepare content for EPUB (better HTML processing)
    let cleanContent = content.content
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/onclick="[^"]*"/gi, '')
      .replace(/onload="[^"]*"/gi, '')
      .replace(/href="javascript:[^"]*"/gi, '');
    
    // Always add title as H1 at the beginning
    cleanContent = `<h1>${content.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</h1>\n\n${cleanContent}`;
    
    // Ensure content is properly formatted for XHTML
    cleanContent = cleanContent
      .replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;')
      .replace(/<br>/gi, '<br/>')
      .replace(/<hr>/gi, '<hr/>')
      .replace(/<img([^>]*?)>/gi, '<img$1/>');

    // Create EPUB options (for reference, not used in manual generation)
    // const options = {
    //   title: content.title,
    //   author: content.author || 'Unknown Author',
    //   description: content.description || 'Converted website content',
    //   publisher: 'Website to Book Converter',
    //   date: new Date().toISOString().split('T')[0],
    //   lang: 'en',
    //   content: [
    //     {
    //       title: content.title,
    //       data: cleanContent
    //     }
    //   ],
    //   verbose: false,
    // };

    // Update progress: Generating EPUB
    await updateProgress(sessionId, 'generating', 60, 'Generating EPUB structure...');

    // Generate EPUB manually using JSZip
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const JSZip = require('jszip');
      const zip = new JSZip();
      
      console.log('Creating EPUB manually...');
      console.log('Temp file path:', tempFilePath);
      
      // Create mimetype file (must be first and uncompressed)
      zip.file('mimetype', 'application/epub+zip');
      
      // Create META-INF directory
      const metaInf = zip.folder('META-INF');
      metaInf?.file('container.xml', `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`);
      
      // Create OEBPS directory
      const oebps = zip.folder('OEBPS');
      
      // Create content.opf (package file)
      const contentOpf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>${content.title}</dc:title>
    <dc:creator>${content.author || 'Unknown Author'}</dc:creator>
    <dc:publisher>Website to Book Converter</dc:publisher>
    <dc:date>${new Date().toISOString().split('T')[0]}</dc:date>
    <dc:language>en</dc:language>
    <dc:identifier id="BookId">generated-${Date.now()}</dc:identifier>
  </metadata>
  <manifest>
    <item id="toc" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="chapter1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="toc">
    <itemref idref="chapter1"/>
  </spine>
</package>`;
      
      oebps?.file('content.opf', contentOpf);
      
      // Create toc.ncx (table of contents)
      const tocNcx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="generated-${Date.now()}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle>
    <text>${content.title}</text>
  </docTitle>
  <navMap>
    <navPoint id="navpoint-1" playOrder="1">
      <navLabel>
        <text>${content.title}</text>
      </navLabel>
      <content src="chapter1.xhtml"/>
    </navPoint>
  </navMap>
</ncx>`;
      
      oebps?.file('toc.ncx', tocNcx);
      
      // Create chapter1.xhtml (main content) with better formatting
      const chapterXhtml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>${content.title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</title>
  <style type="text/css">
    body { 
      font-family: Georgia, "Times New Roman", serif; 
      margin: 2em; 
      line-height: 1.8; 
      color: #333;
      font-size: 16px;
    }
    h1 { 
      color: #2c3e50; 
      font-size: 2.5em; 
      margin: 1em 0 0.5em 0; 
      font-weight: bold;
      text-align: center;
      border-bottom: 3px solid #3498db;
      padding-bottom: 0.5em;
    }
    h2 { 
      color: #34495e; 
      font-size: 1.8em; 
      margin: 1.5em 0 0.8em 0; 
      font-weight: bold;
      border-left: 5px solid #3498db;
      padding-left: 1em;
    }
    h3 { 
      color: #34495e; 
      font-size: 1.4em; 
      margin: 1.2em 0 0.6em 0; 
      font-weight: bold;
    }
    h4, h5, h6 { 
      color: #555; 
      margin: 1em 0 0.5em 0; 
      font-weight: bold;
    }
    p { 
      margin-bottom: 1.2em; 
      text-align: justify;
      text-indent: 1.5em;
    }
    blockquote { 
      margin: 1.5em 0; 
      padding: 1em 1.5em; 
      border-left: 4px solid #3498db; 
      background-color: #f8f9fa;
      font-style: italic;
      color: #555;
    }
    ul, ol { 
      margin: 1em 0; 
      padding-left: 2em;
    }
    li { 
      margin-bottom: 0.5em;
      line-height: 1.6;
    }
    code { 
      font-family: "Consolas", "Monaco", "Courier New", monospace; 
      background-color: #f1f2f6; 
      padding: 0.2em 0.4em; 
      border-radius: 3px;
      font-size: 0.9em;
      color: #e74c3c;
    }
    pre { 
      font-family: "Consolas", "Monaco", "Courier New", monospace; 
      background-color: #2c3e50; 
      color: #ecf0f1;
      padding: 1.5em; 
      margin: 1.5em 0; 
      border-radius: 5px;
      overflow-x: auto;
      font-size: 0.9em;
      line-height: 1.4;
    }
    pre code {
      background-color: transparent;
      color: #ecf0f1;
      padding: 0;
    }
    a {
      color: #3498db;
      text-decoration: underline;
    }
    strong, b {
      font-weight: bold;
      color: #2c3e50;
    }
    em, i {
      font-style: italic;
    }
  </style>
</head>
<body>
  ${cleanContent}
</body>
</html>`;
      
      oebps?.file('chapter1.xhtml', chapterXhtml);
      
      // Update progress: Finalizing
      await updateProgress(sessionId, 'finalizing', 80, 'Finalizing EPUB file...');
      
      // Generate ZIP file
      const zipBuffer = await zip.generateAsync({ 
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 9 }
      });
      
      // Write to file
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      await require('fs').promises.writeFile(tempFilePath, zipBuffer);
      
      console.log('EPUB generation completed successfully');
      
      // Update progress: Completed
      await updateProgress(sessionId, 'completed', 100, 'EPUB generation completed!');
    } catch (epubError) {
      console.error('EPUB generation error:', epubError);
      console.error('Stack trace:', epubError instanceof Error ? epubError.stack : 'No stack trace');
      
      // Update progress: Error
      await updateProgress(sessionId, 'error', 0, `EPUB generation failed: ${epubError instanceof Error ? epubError.message : 'Unknown error'}`);
      
      throw new Error(`EPUB generation failed: ${epubError instanceof Error ? epubError.message : 'Unknown error'}`);
    }

    // Read the generated file
    const epubBuffer = await readFile(tempFilePath);

    // Clean up temp file
    try {
      await unlink(tempFilePath);
    } catch (error) {
      console.warn('Failed to clean up temp file:', error);
    }

    // Create safe filename for download
    const safeTitle = content.title
      .replace(/[^a-zA-Z0-9\s\-_]/g, '')
      .replace(/\s+/g, '-')
      .substring(0, 50);

    // Return EPUB file
    return new NextResponse(new Uint8Array(epubBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/epub+zip',
        'Content-Disposition': `attachment; filename="${safeTitle}.epub"`,
        'Content-Length': epubBuffer.length.toString(),
      },
    });

  } catch (error: unknown) {
    console.error('EPUB generation error:', error);
    
    // Update progress: Error
    await updateProgress(sessionId, 'error', 0, `Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    
    return NextResponse.json(
      { error: 'Failed to generate EPUB file', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}