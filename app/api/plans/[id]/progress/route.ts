import { NextResponse } from 'next/server';
import { withErrors, requireObjectId } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { getPlanProgress } from '@/lib/services/plans';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    return NextResponse.json({ progress: await getPlanProgress(user.id, requireObjectId(id)) });
  });
}
