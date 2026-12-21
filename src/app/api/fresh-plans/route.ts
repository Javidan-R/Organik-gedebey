import { NextResponse } from 'next/server';
import { listFreshCampaigns } from '@/lib/fresh/queries';
import { freshError } from '@/lib/fresh/http';
export async function GET() {
  try { return NextResponse.json({ campaigns: await listFreshCampaigns() }, { headers: { 'Cache-Control': 'no-store' } }); }
  catch (error) { return freshError(error); }
}
