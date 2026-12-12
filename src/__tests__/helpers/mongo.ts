import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '@/db/mongoose';
import { User } from '@/db/models/user';
import { createSession, SESSION_COOKIE } from '@/lib/auth/session';

let server: MongoMemoryServer | null = null;
let testCookie: string | null = null;

/** Starts an in-memory mongod for the current test file and connects the app to it. */
export async function startTestDb(): Promise<void> {
  server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri();
  await connectDb();
}

export async function stopTestDb(): Promise<void> {
  await disconnectDb();
  if (server) {
    await server.stop();
    server = null;
  }
}

/** Empties every collection and forgets the test login cookie. */
export async function clearDb(): Promise<void> {
  const collections = mongoose.connection.collections;
  for (const collection of Object.values(collections)) {
    await collection.deleteMany({});
  }
  testCookie = null;
}

/** Creates a user with a real session and makes it the default caller for jsonRequest. */
export async function loginTestUser(username = 'tester', githubId = 1): Promise<{ userId: string }> {
  const user = await User.create({ githubId, username, avatarUrl: `https://avatars.example/${username}` });
  const { token } = await createSession(String(user._id));
  testCookie = `${SESSION_COOKIE}=${token}`;
  return { userId: String(user._id) };
}

/** Cookie header of the default test login, or null when logged out. */
export function currentTestCookie(): string | null {
  return testCookie;
}

/**
 * Builds a Request with an optional JSON body. The default caller is the logged-in test user;
 * pass cookie = null to send the request anonymously.
 */
export function jsonRequest(
  method: string,
  url: string,
  body?: unknown,
  cookie: string | null = testCookie,
): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (cookie) headers.cookie = cookie;
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Route handlers receive dynamic segments as a Promise in Next.js 15. */
export function routeParams<T extends Record<string, string>>(params: T): { params: Promise<T> } {
  return { params: Promise.resolve(params) };
}
