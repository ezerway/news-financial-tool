import { NextResponse, connection } from 'next/server';
import { getPlaywrightQueueSnapshot } from '@/services/playwright-queue';

export async function GET() {
  await connection();
  try {
    const queue = getPlaywrightQueueSnapshot();
    return NextResponse.json(
      { success: true, ...queue },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
