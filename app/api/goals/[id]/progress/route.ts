import { NextResponse } from 'next/server';
import { withErrors, requireObjectId } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { getGoalProgress } from '@/lib/services/goals';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    return NextResponse.json({ progress: await getGoalProgress(user.id, requireObjectId(id)) });
  });
}
