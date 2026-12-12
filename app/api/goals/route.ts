import { NextResponse } from 'next/server';
import { withErrors, readJson, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { goalCreateSchema } from '@/lib/schemas';
import { createGoal, listGoals } from '@/lib/services/goals';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const yearParam = new URL(request.url).searchParams.get('year');
    let year: number | undefined;
    if (yearParam !== null) {
      year = Number(yearParam);
      if (!Number.isInteger(year)) {
        throw new HttpError(400, 'year must be an integer');
      }
    }
    return NextResponse.json({ goals: await listGoals(user.id, year) });
  });
}

export async function POST(request: Request) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const input = goalCreateSchema.parse(await readJson(request));
    const goal = await createGoal(user.id, input);
    return NextResponse.json({ goal }, { status: 201 });
  });
}
