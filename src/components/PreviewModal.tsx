'use client';

import React, { useState, useEffect } from 'react';

interface PreviewModalProps {
  isOpen: boolean;
  url: string;
  onClose: () => void;
  onGenerate: () => void;
}

export default function PreviewModal({ isOpen, url, onClose, onGenerate }: PreviewModalProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [showFallback, setShowFallback] = useState(false);

  const handleIframeLoad = () => {
    console.log('Iframe loaded successfully');
    setIsLoading(false);
    setHasError(false);
    setShowFallback(false);
  };

  const handleIframeError = () => {
    console.log('Iframe failed to load');
    setIsLoading(false);
    setHasError(true);
    setShowFallback(true);
  };

  const handleTryAgain = () => {
    setIsLoading(true);
    setHasError(false);
    setShowFallback(false);
  };

  // Reset and try to load iframe when modal opens
  useEffect(() => {
    if (isOpen) {
      console.log('Modal opened, starting iframe load attempt');
      setIsLoading(true);
      setHasError(false);
      setShowFallback(false);
      
      // Set a timeout to show fallback if iframe doesn't load
      const timer = setTimeout(() => {
        console.log('Timeout reached, showing fallback');
        setIsLoading(false);
        setShowFallback(true);
      }, 3000); // Give it 3 seconds to load

      // Listen for CSP errors
      const handleError = (event: ErrorEvent) => {
        if (event.message && event.message.includes('frame')) {
          console.log('CSP frame error detected');
          setIsLoading(false);
          setHasError(true);
          setShowFallback(true);
          clearTimeout(timer);
        }
      };

      window.addEventListener('error', handleError);

      return () => {
        clearTimeout(timer);
        window.removeEventListener('error', handleError);
      };
    }
  }, [isOpen, url]);

  return isOpen ? (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-system-background rounded-xl w-full max-w-7xl h-full max-h-[90vh] shadow-2xl border border-gray-200 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-separator">
          <div className="flex-1">
            <h3 className="text-xl font-semibold text-label">Website Preview</h3>
            <p className="text-secondary-label text-sm mt-1 truncate max-w-2xl">{url}</p>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={onGenerate}
              className="bg-system-blue text-white px-6 py-2 rounded-lg font-medium hover:bg-system-blue/90 transition-colors"
            >
              Generate PDF
            </button>
            <button
              onClick={onClose}
              className="text-secondary-label hover:text-label transition-colors p-1"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Preview Content */}
        <div className="flex-1 relative overflow-hidden">
          {/* Loading State */}
          {isLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-tertiary-system-background z-10">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-system-blue mx-auto mb-4"></div>
                <p className="text-secondary-label">Loading website preview...</p>
              </div>
            </div>
          )}
          
          {/* Fallback Interface - only show when there's an error */}
          {showFallback && (
            <div className="absolute inset-0 flex items-center justify-center bg-tertiary-system-background z-10">
              <div className="text-center max-w-md">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-6 mb-4">
                  <svg className="w-12 h-12 text-blue-500 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                  </svg>
                  <h4 className="font-semibold text-blue-800 mb-2">Preview Not Available</h4>
                  <p className="text-blue-600 text-sm mb-4">
                    This website cannot be previewed in an iframe due to security restrictions. 
                    You can still generate a PDF of this page.
                  </p>
                  <div className="space-y-2">
                    <button
                      onClick={handleTryAgain}
                      className="w-full bg-blue-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-600 transition-colors"
                    >
                      Try Again
                    </button>
                    <button
                      onClick={() => window.open(url, '_blank')}
                      className="w-full bg-gray-500 text-white px-4 py-2 rounded-lg font-medium hover:bg-gray-600 transition-colors flex items-center justify-center"
                    >
                      <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      Open in New Tab
                    </button>
                    <button
                      onClick={onGenerate}
                      className="w-full bg-system-blue text-white px-4 py-2 rounded-lg font-medium hover:bg-system-blue/90 transition-colors"
                    >
                      Generate PDF Anyway
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Iframe - always render, but hidden when fallback is shown */}
          <iframe
            src={url}
            className={`w-full h-full border-0 ${showFallback ? 'hidden' : ''}`}
            onLoad={handleIframeLoad}
            onError={handleIframeError}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            title="Website Preview"
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-4 bg-tertiary-system-background rounded-b-xl">
          <div className="flex items-center text-tertiary-label text-sm">
            <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Preview how the website appears before generating your PDF
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={() => window.open(url, '_blank')}
              className="text-secondary-label hover:text-label transition-colors text-sm flex items-center"
            >
              <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
              Open in New Tab
            </button>
          </div>
        </div>
      </div>
    </div>
  ) : null;
}