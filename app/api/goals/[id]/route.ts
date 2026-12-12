import { NextResponse } from 'next/server';
import { withErrors, readJson, requireObjectId } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { goalUpdateSchema } from '@/lib/schemas';
import { deleteGoal, getGoal, updateGoal } from '@/lib/services/goals';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    return NextResponse.json({ goal: await getGoal(user.id, requireObjectId(id)) });
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    const patch = goalUpdateSchema.parse(await readJson(request));
    return NextResponse.json({ goal: await updateGoal(user.id, requireObjectId(id), patch) });
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    await deleteGoal(user.id, requireObjectId(id));
    return new NextResponse(null, { status: 204 });
  });
}
