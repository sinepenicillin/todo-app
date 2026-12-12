import { NextResponse } from 'next/server';
import { withErrors, HttpError } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';
import { isIsoDate } from '@/lib/validation';
import { todayIso } from '@/lib/dates';
import { getDashboard } from '@/lib/services/dashboard';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withErrors(async () => {
    const user = await requireUser(request);
    const date = new URL(request.url).searchParams.get('date') ?? todayIso();
    if (!isIsoDate(date)) {
      throw new HttpError(400, 'date must be YYYY-MM-DD');
    }
    return NextResponse.json({ dashboard: await getDashboard(user.id, date) });
  });
}
