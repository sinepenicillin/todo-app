import { NextResponse } from 'next/server';
import { withErrors, readJson, requireObjectId } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { taskUpdateSchema } from '@/lib/schemas';
import { deleteTask, getTask, updateTask } from '@/lib/services/tasks';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    return NextResponse.json({ task: await getTask(user.id, requireObjectId(id)) });
  });
}

export async function PATCH(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    const patch = taskUpdateSchema.parse(await readJson(request));
    return NextResponse.json({ task: await updateTask(user.id, requireObjectId(id), patch) });
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const { id } = await params;
    await deleteTask(user.id, requireObjectId(id));
    return new NextResponse(null, { status: 204 });
  });
}
