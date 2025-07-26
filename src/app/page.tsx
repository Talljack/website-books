'use client';

import { useState } from 'react';

interface ExtractedContent {
  title: string;
  content: string;
  author?: string;
  description?: string;
}

export default function Home() {
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [extractedContent, setExtractedContent] = useState<ExtractedContent | null>(null);
  const [step, setStep] = useState<'input' | 'preview' | 'generating'>('input');
  const [outputFormat, setOutputFormat] = useState<'epub' | 'pdf' | 'complete-pdf'>('pdf');

  const handleExtractOrGenerate = async () => {
    if (!url.trim()) return;
    
    // Complete PDF generation doesn't need preview, go directly
    if (outputFormat === 'complete-pdf') {
      handleGenerateCompletePDF();
      return;
    }
    
    // For other formats, extract content first for preview
    setIsLoading(true);
    setStep('preview');
    
    try {
      const response = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      
      if (!response.ok) throw new Error('Failed to extract content');
      
      const data = await response.json();
      setExtractedContent(data);
    } catch (error) {
      console.error('Error extracting content:', error);
      setStep('input');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGeneratePDF = async () => {
    setIsLoading(true);
    setStep('generating');
    
    try {
      const response = await fetch('/api/generate-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      
      if (!response.ok) throw new Error('Failed to generate PDF');
      
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `${extractedContent?.title || 'website'}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);
      
      setStep('input');
      setExtractedContent(null);
      setUrl('');
    } catch (error) {
      console.error('Error generating PDF:', error);
      setStep('preview');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateCompletePDF = async () => {
    setIsLoading(true);
    setStep('generating');
    
    try {
      const response = await fetch('/api/generate-complete-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      
      if (!response.ok) throw new Error('Failed to generate complete PDF');
      
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `${extractedContent?.title || 'website'}-complete.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);
      
      setStep('input');
      setExtractedContent(null);
      setUrl('');
    } catch (error) {
      console.error('Error generating complete PDF:', error);
      setStep('input'); // Go back to input for complete PDF since it doesn't need preview
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerate = () => {
    if (outputFormat === 'pdf') {
      handleGeneratePDF();
    } else if (outputFormat === 'complete-pdf') {
      handleGenerateCompletePDF();
    } else {
      handleGenerateEPUB();
    }
  };

  const handleGenerateEPUB = async () => {
    if (!extractedContent) return;
    
    setIsLoading(true);
    setStep('generating');
    
    try {
      const response = await fetch('/api/generate-epub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url,
          content: extractedContent,
        }),
      });
      
      if (!response.ok) throw new Error('Failed to generate EPUB');
      
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `${extractedContent.title || 'book'}.epub`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);
      
      setStep('input');
      setExtractedContent(null);
      setUrl('');
    } catch (error) {
      console.error('Error generating EPUB:', error);
      setStep('preview');
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setStep('input');
    setExtractedContent(null);
    setUrl('');
  };

  return (
    <div className="bg-system-background text-label min-h-screen">
      <div className="max-w-6xl mx-auto px-6 py-12">
        {/* Header */}
        <header className="text-center mb-12">
          <div className="flex justify-center items-center mb-6">
            <div className="bg-system-blue/10 p-4 rounded-2xl">
              <svg className="w-12 h-12 text-system-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.746 0 3.332.477 4.5 1.253v13C19.832 18.477 18.246 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
          </div>
          <h1 className="text-5xl font-bold text-label mb-4 tracking-tight">
            Website to Document
          </h1>
          <p className="text-secondary-label text-xl max-w-2xl mx-auto">
            Transform any website into a beautiful PDF or EPUB document for reading and archiving
          </p>
        </header>

        {/* Main Content */}
        <main className="space-y-8">
          {step === 'input' && (
            <div className="bg-secondary-system-background rounded-2xl p-8 shadow-lg">
              <div className="flex items-center mb-6">
                <div className="bg-system-blue/10 p-2 rounded-lg mr-3">
                  <svg className="w-6 h-6 text-system-blue" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                  </svg>
                </div>
                <h2 className="text-2xl font-semibold text-label">
                  Enter Website URL
                </h2>
              </div>
              
              <div className="space-y-6">
                {/* Format Selection */}
                <div className="bg-secondary-system-background rounded-2xl p-6 shadow-lg">
                  <h3 className="font-semibold text-label mb-4">Choose Output Format</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <button
                      onClick={() => setOutputFormat('pdf')}
                      className={`px-4 py-3 rounded-xl font-semibold transition-all text-center ${
                        outputFormat === 'pdf'
                          ? 'bg-system-blue text-white shadow-lg'
                          : 'bg-tertiary-system-background text-label hover:bg-quaternary-system-background'
                      }`}
                    >
                      📄 Single Page PDF
                      <div className="text-xs mt-1 opacity-75">Current page only</div>
                    </button>
                    <button
                      onClick={() => setOutputFormat('complete-pdf')}
                      className={`px-4 py-3 rounded-xl font-semibold transition-all text-center ${
                        outputFormat === 'complete-pdf'
                          ? 'bg-system-blue text-white shadow-lg'
                          : 'bg-tertiary-system-background text-label hover:bg-quaternary-system-background'
                      }`}
                    >
                      📑 Complete Website PDF
                      <div className="text-xs mt-1 opacity-75">All navigation pages</div>
                    </button>
                    <button
                      onClick={() => setOutputFormat('epub')}
                      className={`px-4 py-3 rounded-xl font-semibold transition-all text-center ${
                        outputFormat === 'epub'
                          ? 'bg-system-blue text-white shadow-lg'
                          : 'bg-tertiary-system-background text-label hover:bg-quaternary-system-background'
                      }`}
                    >
                      📚 EPUB E-book
                      <div className="text-xs mt-1 opacity-75">For e-readers</div>
                    </button>
                  </div>
                </div>

                {/* URL Input */}
                <div className="relative">
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/article"
                    className="w-full px-6 py-4 bg-tertiary-system-background text-label border border-separator rounded-xl focus:outline-none focus:ring-2 focus:ring-system-blue focus:border-transparent transition-all text-lg"
                    onKeyDown={(e) => e.key === 'Enter' && handleExtractOrGenerate()}
                  />
                  <div className="absolute inset-y-0 right-0 flex items-center pr-4">
                    <svg className="w-5 h-5 text-tertiary-label" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9v-9m0 9c-1.657 0-3-4.03-3-9s1.343-9 3-9m0 9c1.657 0 3 4.03 3 9s-1.343 9-3-9" />
                    </svg>
                  </div>
                </div>
                
                <button
                  onClick={handleExtractOrGenerate}
                  disabled={!url.trim() || isLoading}
                  className="w-full bg-system-blue text-white px-8 py-4 rounded-xl font-semibold hover:bg-system-blue/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all text-lg shadow-lg"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-3"></div>
                      {outputFormat === 'complete-pdf' ? 'Analyzing Website...' : 'Extracting Content...'}
                    </div>
                  ) : (
                    outputFormat === 'complete-pdf' 
                      ? 'Generate Complete Website PDF' 
                      : 'Extract & Preview'
                  )}
                </button>
              </div>
            </div>
          )}

          {step === 'preview' && extractedContent && (
            <div className="space-y-6">
              {/* Preview Header */}
              <div className="bg-secondary-system-background rounded-2xl p-6 shadow-lg">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-2xl font-semibold text-label">Content Preview</h2>
                  <button
                    onClick={handleReset}
                    className="text-secondary-label hover:text-label transition-colors"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="font-semibold text-label mb-2">Book Title</h3>
                    <p className="text-secondary-label text-lg">{extractedContent.title}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-label mb-2">Source</h3>
                    <p className="text-secondary-label text-sm truncate">{url}</p>
                  </div>
                </div>
              </div>

              {/* Content Preview */}
              <div className="bg-secondary-system-background rounded-2xl p-6 shadow-lg">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-label">Content Preview</h3>
                  <div className="text-secondary-label text-sm">
                    {extractedContent.content.replace(/<[^>]*>/g, '').split(/\s+/).length} words
                  </div>
                </div>
                <div className="bg-tertiary-system-background rounded-xl p-6 max-h-[600px] overflow-y-auto">
                  <div 
                    className="prose prose-lg max-w-none text-label
                              prose-headings:text-label prose-headings:font-semibold
                              prose-h1:text-2xl prose-h1:mb-4 prose-h1:mt-0
                              prose-h2:text-xl prose-h2:mb-3 prose-h2:mt-6
                              prose-h3:text-lg prose-h3:mb-2 prose-h3:mt-4
                              prose-p:text-label prose-p:mb-4 prose-p:leading-relaxed
                              prose-blockquote:border-l-4 prose-blockquote:border-system-blue/30 
                              prose-blockquote:pl-4 prose-blockquote:italic prose-blockquote:text-secondary-label
                              prose-ul:text-label prose-ol:text-label prose-li:mb-1
                              prose-code:bg-quaternary-system-background prose-code:px-1 prose-code:py-0.5 
                              prose-code:rounded prose-code:text-sm prose-code:text-label
                              prose-pre:bg-quaternary-system-background prose-pre:p-4 prose-pre:rounded-lg 
                              prose-pre:overflow-x-auto prose-pre:text-sm prose-pre:text-label"
                    dangerouslySetInnerHTML={{ __html: extractedContent.content }}
                  />
                </div>
                <div className="mt-4 flex items-center text-tertiary-label text-sm">
                  <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  This is how your content will appear in the generated EPUB book
                </div>
              </div>

              {/* Format Selection */}
              <div className="bg-secondary-system-background rounded-2xl p-6 shadow-lg mb-6">
                <h3 className="font-semibold text-label mb-4">Choose Output Format</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <button
                    onClick={() => setOutputFormat('pdf')}
                    className={`px-4 py-3 rounded-xl font-semibold transition-all text-center ${
                      outputFormat === 'pdf'
                        ? 'bg-system-blue text-white shadow-lg'
                        : 'bg-tertiary-system-background text-label hover:bg-quaternary-system-background'
                    }`}
                  >
                    📄 Single Page PDF
                    <div className="text-xs mt-1 opacity-75">Current page only</div>
                  </button>
                  <button
                    onClick={() => setOutputFormat('complete-pdf')}
                    className={`px-4 py-3 rounded-xl font-semibold transition-all text-center ${
                      outputFormat === 'complete-pdf'
                        ? 'bg-system-blue text-white shadow-lg'
                        : 'bg-tertiary-system-background text-label hover:bg-quaternary-system-background'
                    }`}
                  >
                    📑 Complete Website PDF
                    <div className="text-xs mt-1 opacity-75">All linked pages</div>
                  </button>
                  <button
                    onClick={() => setOutputFormat('epub')}
                    className={`px-4 py-3 rounded-xl font-semibold transition-all text-center ${
                      outputFormat === 'epub'
                        ? 'bg-system-blue text-white shadow-lg'
                        : 'bg-tertiary-system-background text-label hover:bg-quaternary-system-background'
                    }`}
                  >
                    📚 EPUB E-book
                    <div className="text-xs mt-1 opacity-75">For e-readers</div>
                  </button>
                </div>
              </div>

              {/* Generate Button */}
              <div className="flex gap-4">
                <button
                  onClick={handleReset}
                  className="flex-1 bg-tertiary-system-background text-label px-6 py-4 rounded-xl font-semibold hover:bg-quaternary-system-background transition-all"
                >
                  Try Another URL
                </button>
                <button
                  onClick={handleGenerate}
                  disabled={isLoading}
                  className="flex-2 bg-system-blue text-white px-8 py-4 rounded-xl font-semibold hover:bg-system-blue/90 disabled:opacity-50 transition-all shadow-lg"
                >
                  {isLoading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-3"></div>
                      Generating {outputFormat.toUpperCase()}...
                    </div>
                  ) : (
                    `Generate ${outputFormat.toUpperCase()} ${outputFormat === 'pdf' ? 'Document' : 'Book'}`
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Features Grid */}
          {step === 'input' && (
            <div className="grid md:grid-cols-3 gap-6 mt-16">
              <div className="bg-secondary-system-background rounded-2xl p-6 text-center">
                <div className="bg-system-green/10 p-4 rounded-xl w-fit mx-auto mb-4">
                  <svg className="w-8 h-8 text-system-green" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-label mb-2">
                  Complete Website Extraction
                </h3>
                <p className="text-secondary-label">
                  Extract single pages or entire websites with all navigation pages for comprehensive offline reading
                </p>
              </div>

              <div className="bg-secondary-system-background rounded-2xl p-6 text-center">
                <div className="bg-system-orange/10 p-4 rounded-xl w-fit mx-auto mb-4">
                  <svg className="w-8 h-8 text-system-orange" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-label mb-2">
                  Multiple Formats
                </h3>
                <p className="text-secondary-label">
                  Generate PDF files with preserved layout or EPUB books compatible with Apple Books and e-readers
                </p>
              </div>

              <div className="bg-secondary-system-background rounded-2xl p-6 text-center">
                <div className="bg-system-purple/10 p-4 rounded-xl w-fit mx-auto mb-4">
                  <svg className="w-8 h-8 text-system-purple" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-label mb-2">
                  Beautiful Typography
                </h3>
                <p className="text-secondary-label">
                  Preserve formatting, images, and create a beautiful reading experience with proper typography
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
