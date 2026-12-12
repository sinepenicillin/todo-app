import { NextResponse } from 'next/server';
import { withErrors, readJson, requireObjectId } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { statusUpdateSchema } from '@/lib/schemas';
import { setTaskStatus } from '@/lib/services/tasks';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    const { status } = statusUpdateSchema.parse(await readJson(request));
    return NextResponse.json({ task: await setTaskStatus(user.id, requireObjectId(id), status) });
  });
}
