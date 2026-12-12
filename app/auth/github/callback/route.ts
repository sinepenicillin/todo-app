import { handleCallback } from '@/lib/auth/oauth';
import { withErrors } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return withErrors(async () => handleCallback(request));
}
