# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Next.js application for converting websites into importable book format. The project uses the latest technology stack including:

- **Next.js 15.4.2** with App Router
- **React 19.1.0**
- **TypeScript 5**
- **Tailwind CSS 4**
- **Apple UIKit Colors** system via `tailwindcss-uikit-colors`

## Development Commands

- `pnpm dev` - Start development server
- `pnpm build` - Build production bundle
- `pnpm start` - Start production server
- `pnpm lint` - Run ESLint
- `pnpm install` - Install dependencies
- `pnpm lint:claude` - Run code linting with Claude

## Project Structure

- `src/app/` - Next.js App Router pages and layouts
- `src/components/` - Reusable React components
- `public/` - Static assets

## Color System Rules

**IMPORTANT**: Always use the Apple UIKit color system for components:

- Use semantic color names like `bg-system-background`, `text-label`, `text-secondary-label`
- Prefer system colors over custom colors for consistency with iOS/macOS design
- Colors automatically adapt to light/dark mode
- Reference: https://github.com/Innei/apple-uikit-colors

### Common UIKit Color Classes:
- `bg-system-background` - Primary background
- `bg-secondary-system-background` - Secondary background  
- `text-label` - Primary text
- `text-secondary-label` - Secondary text
- `text-tertiary-label` - Tertiary text
- `bg-system-fill` - Fill colors for buttons/controls

## Website-to-Book Conversion Architecture

### Core Functionality
Convert websites into EPUB format compatible with Apple Books and other e-readers.

### Technical Stack for Conversion

**EPUB Generation:**
- `@lesjoursfr/html-to-epub` - Server-side EPUB generation (preferred for Node.js)
- `jEpub` - Client-side EPUB generation (TypeScript support, browser-based)

**Content Extraction:**
- `cheerio` - For static HTML content parsing (jQuery-like server-side)
- `puppeteer` + `@sparticuz/chromium-min` - For dynamic/JavaScript-rendered content
- Hybrid approach: Use Puppeteer to render, then Cheerio to parse

**Implementation Flow:**
1. **URL Input** - User provides website URL
2. **Content Detection** - Determine if static or dynamic content
3. **Content Extraction** - Scrape and clean content using appropriate method
4. **Content Processing** - Format text, extract images, create chapters
5. **EPUB Generation** - Convert to EPUB with metadata and proper structure
6. **Download/Export** - Provide downloadable EPUB file

### API Routes Structure
- `/api/scrape` - Extract website content
- `/api/convert` - Convert extracted content to EPUB
- `/api/download` - Serve generated EPUB files

### Content Processing Rules
- Extract main article content, filter out navigation/ads
- Preserve images with proper attribution
- Maintain text hierarchy (headings, paragraphs)
- Handle code blocks and special formatting
- Generate table of contents from headings

## Architecture Guidelines

- Follow Next.js App Router conventions
- Use TypeScript for all components
- Implement responsive design with Tailwind CSS
- Maintain consistent styling with Apple UIKit color system
- Focus on clean, readable code for website-to-book conversion functionality
- Handle long-running scraping operations with proper loading states
- Implement error handling for invalid URLs and scraping failures

## Code Quality Rules

- Always check the code linting and formatting
