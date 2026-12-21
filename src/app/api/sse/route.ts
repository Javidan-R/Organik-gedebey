import { NextRequest } from "next/server";

export const dynamic = 'force-dynamic';

interface SSEEvent {
  type: 'ping' | 'order' | 'notification' | 'system';
  timestamp: number;
  data?: unknown;
} 

export async function GET(req: NextRequest) {
  const encoder = new TextEncoder();
  const clientId = crypto.randomUUID();
  
  // Track active connections for admin monitoring
  // logger.info(`[SSE] Client connected: ${clientId}`);
   
  const stream = new ReadableStream({
    start(controller) {
      // Send initial connection message
      const connectMsg: SSEEvent = {
        type: 'system',
        timestamp: Date.now(),
        data: { clientId, status: 'connected' }
      };
      controller.enqueue(encoder.encode(`event: connect\ndata: ${JSON.stringify(connectMsg)}\n\n`));
      
      // Keep-alive ping every 15 seconds (reduced from 30 for better responsiveness)
      const pingInterval = setInterval(() => {
        const pingMsg: SSEEvent = {
          type: 'ping',
          timestamp: Date.now()
        };
        controller.enqueue(encoder.encode(`event: ping\ndata: ${JSON.stringify(pingMsg)}\n\n`));
      }, 15000);
      
      // Cleanup on disconnect
      const cleanup = () => {
        clearInterval(pingInterval);

      };
      req.signal.addEventListener('abort', cleanup, { once: true });
    },
    cancel() {
      // logger.warn(`[SSE] Stream cancelled: ${clientId}`);
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable nginx buffering
    },
  });
}