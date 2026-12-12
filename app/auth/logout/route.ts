import { logout } from '@/lib/auth/oauth';
import { withErrors } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return withErrors(async () => logout(request));
}
