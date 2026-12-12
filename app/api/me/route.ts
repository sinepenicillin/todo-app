import { NextResponse } from 'next/server';
import { withErrors } from '@/lib/http';
import { requireUser } from '@/lib/auth/guard';

export const dynamic = 'force-dynamic';

/** The logged-in user (username, avatarUrl), or 401. */
export async function GET(request: Request) {
  return withErrors(async () => {
    const user = await requireUser(request);
    return NextResponse.json({ user: { username: user.username, avatarUrl: user.avatarUrl } });
  });
}
