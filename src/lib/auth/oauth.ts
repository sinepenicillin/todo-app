import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { connectDb } from '@/db/mongoose';
import { User } from '@/db/models/user';
import { buildAuthorizeUrl, exchangeCode } from './github';
import { createSession, deleteSession, SESSION_COOKIE } from './session';
import { cookieOptions, readCookie, readSessionToken } from './cookies';

export const STATE_COOKIE = 'oauth_state';
const STATE_TTL_SECONDS = 10 * 60;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** The callback URL is derived from the request, so local and deployed hosts both work. */
export function callbackUrl(request: Request): string {
  return new URL('/auth/github/callback', request.url).toString();
}

/** GET /auth/github: store a one-time state in a short-lived cookie and send the user to GitHub. */
export function startLogin(request: Request): NextResponse {
  const state = randomBytes(16).toString('base64url');
  const response = NextResponse.redirect(buildAuthorizeUrl(state, callbackUrl(request)), 302);
  response.cookies.set(STATE_COOKIE, state, { ...cookieOptions, maxAge: STATE_TTL_SECONDS });
  return response;
}

function failedLogin(request: Request, reason: string): NextResponse {
  const response = NextResponse.redirect(new URL(`/dashboard?authError=${reason}`, request.url), 302);
  response.cookies.set(STATE_COOKIE, '', { ...cookieOptions, maxAge: 0 });
  return response;
}

/**
 * GET /auth/github/callback: verify state, exchange the code, upsert the user
 * (username and avatar_url), create a server session, and set the session cookie.
 */
export async function handleCallback(request: Request, fetchImpl?: FetchLike): Promise<NextResponse> {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expectedState = readCookie(request, STATE_COOKIE);

  if (!code || !state || !expectedState || state !== expectedState) {
    return failedLogin(request, 'state');
  }

  let profile;
  try {
    profile = await exchangeCode(code, { redirectUri: callbackUrl(request), fetchImpl });
  } catch {
    return failedLogin(request, 'github');
  }

  await connectDb();
  const user = await User.findOneAndUpdate(
    { githubId: profile.githubId },
    { username: profile.username, avatarUrl: profile.avatarUrl },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  const { token, expiresAt } = await createSession(String(user._id));

  const response = NextResponse.redirect(new URL('/dashboard', request.url), 302);
  response.cookies.set(SESSION_COOKIE, token, { ...cookieOptions, expires: expiresAt });
  response.cookies.set(STATE_COOKIE, '', { ...cookieOptions, maxAge: 0 });
  return response;
}

/** POST /auth/logout: delete the server session document and expire the cookie. */
export async function logout(request: Request): Promise<NextResponse> {
  await deleteSession(readSessionToken(request));
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', { ...cookieOptions, maxAge: 0 });
  return response;
}
