import { NextRequest, NextResponse } from 'next/server';
import axios from 'axios';
import * as cheerio from 'cheerio';

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json();

    if (!url) {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      return NextResponse.json({ error: 'Invalid URL format' }, { status: 400 });
    }

    // Fetch the webpage content
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive',
      },
      timeout: 0,
    });

    const $ = cheerio.load(response.data);

    // Remove unwanted elements
    $('script, style, nav, footer, header, aside, .ad, .advertisement, .sidebar, .menu, .navigation, .breadcrumb, .social, .share, .comment, .popup, .modal').remove();

    // Extract title
    let title = $('title').text().trim() || 
                $('h1').first().text().trim() || 
                $('meta[property="og:title"]').attr('content') || 
                'Untitled Article';

    // Extract main content
    let content = '';
    
    // Try to find main content area
    const contentSelectors = [
      'article',
      '[role="main"]',
      '.main-content',
      '.content',
      '.post-content',
      '.entry-content',
      '.article-content',
      '.story-body',
      '.post-body',
      'main',
      '.container .row .col',
    ];

    let contentElement;
    for (const selector of contentSelectors) {
      contentElement = $(selector);
      if (contentElement.length > 0 && contentElement.text().trim().length > 200) {
        break;
      }
    }

    // Fallback to body if no specific content area found
    if (!contentElement || contentElement.length === 0) {
      contentElement = $('body');
    }

    // Clean and extract text content
    contentElement.find('script, style, nav, footer, header, aside, .ad, .advertisement, .sidebar, .menu, .navigation, .breadcrumb, .social, .share, .comment').remove();
    
    // Process paragraphs and headings
    const processedContent: string[] = [];
    
    contentElement.find('h1, h2, h3, h4, h5, h6, p, blockquote, ul, ol, pre, code').each((_, element) => {
      const $el = $(element);
      const text = $el.text().trim();
      
      if (text.length > 10) { // Filter out very short elements
        const tagName = element.tagName.toLowerCase();
        
        if (tagName.startsWith('h')) {
          processedContent.push(`<${tagName}>${text}</${tagName}>`);
        } else if (tagName === 'p') {
          processedContent.push(`<p>${text}</p>`);
        } else if (tagName === 'blockquote') {
          processedContent.push(`<blockquote>${text}</blockquote>`);
        } else if (tagName === 'ul' || tagName === 'ol') {
          const listItems = $el.find('li').map((_, li) => `<li>${$(li).text().trim()}</li>`).get().join('');
          if (listItems) {
            processedContent.push(`<${tagName}>${listItems}</${tagName}>`);
          }
        } else if (tagName === 'pre' || tagName === 'code') {
          processedContent.push(`<${tagName}>${text}</${tagName}>`);
        }
      }
    });

    content = processedContent.join('\n\n');

    // If still no content, try a more aggressive approach
    if (content.length < 200) {
      const allText = contentElement.text().trim();
      const paragraphs = allText.split(/\n\s*\n/).filter(p => p.trim().length > 20);
      content = paragraphs.map(p => `<p>${p.trim()}</p>`).join('\n\n');
    }

    // Extract meta information
    const author = $('meta[name="author"]').attr('content') || 
                   $('meta[property="article:author"]').attr('content') || 
                   $('.author').first().text().trim() || 
                   undefined;

    const description = $('meta[name="description"]').attr('content') || 
                       $('meta[property="og:description"]').attr('content') || 
                       undefined;

    // Clean title
    title = title.replace(/\s+/g, ' ').trim();
    
    // Ensure minimum content length
    if (content.length < 100) {
      return NextResponse.json(
        { error: 'Could not extract sufficient content from the webpage' }, 
        { status: 400 }
      );
    }

    return NextResponse.json({
      title,
      content,
      author,
      description,
      wordCount: content.replace(/<[^>]*>/g, '').split(/\s+/).length,
    });

  } catch (error: unknown) {
    console.error('Content extraction error:', error);
    
    const errorCode = error instanceof Error && 'code' in error ? (error as Error & { code: string }).code : null;
    
    if (errorCode === 'ENOTFOUND' || errorCode === 'ECONNREFUSED') {
      return NextResponse.json(
        { error: 'Could not connect to the website. Please check the URL.' }, 
        { status: 400 }
      );
    }
    
    if (errorCode === 'ECONNABORTED') {
      return NextResponse.json(
        { error: 'Request timeout. The website took too long to respond.' }, 
        { status: 408 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to extract content from the webpage' }, 
      { status: 500 }
    );
  }
}