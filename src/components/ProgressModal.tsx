'use client';

import { useEffect, useState } from 'react';

interface ProgressData {
  stage: string;
  progress: number;
  message: string;
  totalPages?: number;
  processedPages?: number;
  error?: string;
  completed?: boolean;
}

interface ProgressModalProps {
  isOpen: boolean;
  sessionId: string | null;
  onClose: () => void;
  onComplete: () => void;
}

export default function ProgressModal({ isOpen, sessionId, onClose, onComplete }: ProgressModalProps) {
  const [progress, setProgress] = useState<ProgressData>({
    stage: 'waiting',
    progress: 0,
    message: 'Initializing...'
  });

  useEffect(() => {
    if (!isOpen || !sessionId) return;

    const pollProgress = async () => {
      try {
        const response = await fetch(`/api/progress?sessionId=${sessionId}`);
        const data: ProgressData = await response.json();
        setProgress(data);

        if (data.completed) {
          onComplete();
        } else if (data.error) {
          // Keep the modal open to show the error
          return;
        }
      } catch (error) {
        console.error('Failed to fetch progress:', error);
        setProgress(prev => ({
          ...prev,
          error: 'Failed to fetch progress updates'
        }));
      }
    };

    // Poll every 500ms for smooth progress updates
    const interval = setInterval(pollProgress, 500);
    
    // Initial poll
    pollProgress();

    return () => clearInterval(interval);
  }, [isOpen, sessionId, onComplete]);

  if (!isOpen) return null;

  const getStageColor = (stage: string) => {
    switch (stage) {
      case 'error': return 'bg-red-500';
      case 'completed': return 'bg-green-500';
      case 'initializing': return 'bg-blue-500';
      case 'extracting': return 'bg-purple-500';
      case 'processing': return 'bg-yellow-500';
      case 'generating': return 'bg-orange-500';
      case 'finalizing': return 'bg-green-400';
      default: return 'bg-gray-500';
    }
  };

  const getStageLabel = (stage: string) => {
    switch (stage) {
      case 'initializing': return 'Initializing';
      case 'extracting': return 'Extracting Navigation';
      case 'processing': return 'Processing Pages';
      case 'generating': return 'Generating PDF';
      case 'finalizing': return 'Finalizing';
      case 'completed': return 'Completed';
      case 'error': return 'Error';
      default: return 'Processing';
    }
  };

  const getModalTitle = () => {
    if (!sessionId) return 'Processing...';
    
    if (sessionId.startsWith('pdf-single-')) {
      return 'Generating Single Page PDF';
    } else if (sessionId.startsWith('epub-')) {
      return 'Generating EPUB E-book';
    } else if (sessionId.startsWith('pdf-')) {
      return 'Generating Complete Website PDF';
    }
    
    return 'Processing...';
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-system-background rounded-lg p-8 max-w-md w-full mx-4 shadow-xl border border-gray-200">
        <div className="text-center">
          <h3 className="text-xl font-semibold text-label mb-6">
            {getModalTitle()}
          </h3>
          
          {/* Progress Bar */}
          <div className="w-full bg-gray-200 rounded-full h-3 mb-4">
            <div 
              className={`h-3 rounded-full transition-all duration-300 ${getStageColor(progress.stage)}`}
              style={{ width: `${progress.progress}%` }}
            />
          </div>
          
          {/* Progress Percentage */}
          <div className="text-2xl font-bold text-label mb-2">
            {Math.round(progress.progress)}%
          </div>
          
          {/* Stage Indicator */}
          <div className="flex items-center justify-center mb-4">
            <div className={`w-3 h-3 rounded-full mr-2 ${getStageColor(progress.stage)}`} />
            <span className="text-secondary-label font-medium">
              {getStageLabel(progress.stage)}
            </span>
          </div>
          
          {/* Current Message */}
          <p className="text-secondary-label mb-4">
            {progress.message}
          </p>
          
          {/* Page Progress (if available) */}
          {progress.totalPages && progress.processedPages !== undefined && (
            <div className="text-sm text-tertiary-label mb-4">
              Processing: {progress.processedPages} / {progress.totalPages} pages
            </div>
          )}
          
          {/* Error Display */}
          {progress.error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
              <div className="text-red-800 font-medium mb-1">Error Occurred</div>
              <div className="text-red-600 text-sm">{progress.error}</div>
            </div>
          )}
          
          {/* Action Buttons */}
          <div className="flex justify-center space-x-4">
            {progress.error && (
              <button
                onClick={onClose}
                className="px-6 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors"
              >
                Close
              </button>
            )}
            
            {progress.completed && (
              <button
                onClick={onClose}
                className="px-6 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
              >
                Done
              </button>
            )}
            
            {!progress.completed && !progress.error && (
              <button
                onClick={onClose}
                className="px-4 py-2 text-secondary-label hover:text-label transition-colors"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}