import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// In-memory progress storage - in production, you'd want to use Redis or a database
const progressStore = new Map<string, {
  stage: string;
  progress: number;
  message: string;
  totalPages?: number;
  processedPages?: number;
  error?: string;
  completed?: boolean;
}>();

export async function GET(req: NextRequest) {
  const sessionId = req.nextUrl.searchParams.get('sessionId');
  
  if (!sessionId) {
    return NextResponse.json({ error: 'Session ID is required' }, { status: 400 });
  }

  const progress = progressStore.get(sessionId) || {
    stage: 'waiting',
    progress: 0,
    message: 'Waiting to start...'
  };

  return NextResponse.json(progress);
}

export async function POST(req: NextRequest) {
  try {
    const { sessionId, stage, progress, message, totalPages, processedPages, error, completed } = await req.json();
    
    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID is required' }, { status: 400 });
    }

    const progressData = {
      stage,
      progress,
      message,
      ...(totalPages !== undefined && { totalPages }),
      ...(processedPages !== undefined && { processedPages }),
      ...(error !== undefined && { error }),
      ...(completed !== undefined && { completed })
    };

    progressStore.set(sessionId, progressData);

    // Clean up completed sessions after 5 minutes
    if (completed || error) {
      setTimeout(() => {
        progressStore.delete(sessionId);
      }, 5 * 60 * 1000);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Progress update error:', error);
    return NextResponse.json({ error: 'Failed to update progress' }, { status: 500 });
  }
}