import { createHash, randomBytes } from 'node:crypto';
import { connectDb } from '@/db/mongoose';
import { Session } from '@/db/models/session';
import { User } from '@/db/models/user';

export const SESSION_COOKIE = 'todo_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export type SessionUser = { id: string; username: string; avatarUrl: string };

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Creates a session. The raw token goes to the caller (cookie); only its hash is stored. */
export async function createSession(
  userId: string,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  await connectDb();
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await Session.create({ tokenHash: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

/** Returns the user behind a token, or null when the token is missing, unknown, or expired. */
export async function getSessionUser(
  token: string | null | undefined,
  now: Date = new Date(),
): Promise<SessionUser | null> {
  if (!token) return null;
  await connectDb();
  const session = await Session.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: now } });
  if (!session) return null;
  const user = await User.findById(session.userId);
  if (!user) return null;
  return { id: String(user._id), username: user.username, avatarUrl: user.avatarUrl };
}

/** Deletes the session document. After this the token can never be used again. */
export async function deleteSession(token: string | null | undefined): Promise<void> {
  if (!token) return;
  await connectDb();
  await Session.deleteOne({ tokenHash: hashToken(token) });
}
