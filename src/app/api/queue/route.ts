import { NextResponse } from 'next/server';
import { getPlaywrightQueueSnapshot } from '@/services/playwright-queue';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const queue = getPlaywrightQueueSnapshot();
    return NextResponse.json({ success: true, ...queue });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
