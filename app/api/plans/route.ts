import { NextResponse } from 'next/server';
import { withErrors, readJson, requireObjectId, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { planCreateSchema } from '@/lib/schemas';
import { isIsoDate, isMonday } from '@/lib/validation';
import { createPlan, listPlans } from '@/lib/services/plans';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const params = new URL(request.url).searchParams;
    const weekStart = params.get('weekStart') ?? undefined;
    const goalId = params.get('goalId') ?? undefined;
    if (weekStart !== undefined && !isIsoDate(weekStart)) {
      throw new HttpError(400, 'weekStart must be YYYY-MM-DD');
    }
    if (weekStart !== undefined && !isMonday(weekStart)) {
      throw new HttpError(400, 'weekStart must be a Monday');
    }
    if (goalId !== undefined) {
      requireObjectId(goalId, 'goalId');
    }
    return NextResponse.json({ plans: await listPlans(user.id, { weekStart, goalId }) });
  });
}

export async function POST(request: Request) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const input = planCreateSchema.parse(await readJson(request));
    const plan = await createPlan(user.id, input);
    return NextResponse.json({ plan }, { status: 201 });
  });
}
