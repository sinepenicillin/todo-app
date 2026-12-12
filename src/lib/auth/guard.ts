import { HttpError } from '@/lib/http';
import { readSessionToken } from './cookies';
import { getSessionUser, type SessionUser } from './session';

/** Resolves the logged-in user for an API request, or throws 401. */
export async function requireUser(request: Request): Promise<SessionUser> {
  const user = await getSessionUser(readSessionToken(request));
  if (!user) {
    throw new HttpError(401, 'Authentication required');
  }
  return user;
}
