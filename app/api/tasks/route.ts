import { NextResponse } from 'next/server';
import { withErrors, readJson, requireObjectId, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { taskCreateSchema } from '@/lib/schemas';
import { isIsoDate } from '@/lib/validation';
import { createTask, listTasks } from '@/lib/services/tasks';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const params = new URL(request.url).searchParams;
    const date = params.get('date') ?? undefined;
    const planId = params.get('planId') ?? undefined;
    const unlinked = params.get('unlinked') === 'true';
    if (date !== undefined && !isIsoDate(date)) {
      throw new HttpError(400, 'date must be YYYY-MM-DD');
    }
    if (planId !== undefined) {
      requireObjectId(planId, 'planId');
    }
    return NextResponse.json({ tasks: await listTasks(user.id, { date, planId, unlinked }) });
  });
}

export async function POST(request: Request) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const input = taskCreateSchema.parse(await readJson(request));
    const task = await createTask(user.id, input);
    return NextResponse.json({ task }, { status: 201 });
  });
}
