import { NextRequest, NextResponse } from 'next/server';
import { cancelQueuedJob } from '@/services/playwright-queue';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const res = cancelQueuedJob(id);
    if (!res.cancelled) {
      return NextResponse.json(
        { success: false, error: res.reason || 'Không thể hủy tác vụ' },
        { status: 400 }
      );
    }
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
