import { NextRequest, NextResponse } from 'next/server';
import { databaseHealthCheck } from '@/lib/db/connectionManager';
import { checkRateLimit, getClientIp, rateLimitResponse } from '@/lib/rate-limit';

export async function GET(request: NextRequest) {
  const limit = checkRateLimit('health-check', getClientIp(request), 60, 60_000);
  if (!limit.allowed) {
    const { body, status, headers } = rateLimitResponse('Too many health checks', limit.retryAfterSec);
    return NextResponse.json(body, { status, headers });
  }
  const health = await databaseHealthCheck();
  return NextResponse.json({ status: health.status, timestamp: health.timestamp }, {
    status: health.status === 'healthy' ? 200 : 503, headers: { 'Cache-Control': 'no-store' },
  });
}
export async function HEAD(request: NextRequest) {
  const response = await GET(request);
  return new NextResponse(null, { status: response.status, headers: response.headers });
}
export function OPTIONS() { return new NextResponse(null, { status: 204 }); }
