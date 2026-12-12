import { NextResponse } from 'next/server';
import { withErrors, readJson, requireObjectId } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { planUpdateSchema } from '@/lib/schemas';
import { deletePlan, getPlan, updatePlan } from '@/lib/services/plans';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    return NextResponse.json({ plan: await getPlan(user.id, requireObjectId(id)) });
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    const patch = planUpdateSchema.parse(await readJson(request));
    return NextResponse.json({ plan: await updatePlan(user.id, requireObjectId(id), patch) });
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    await deletePlan(user.id, requireObjectId(id));
    return new NextResponse(null, { status: 204 });
  });
}
