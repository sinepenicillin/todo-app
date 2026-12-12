import mongoose from 'mongoose';

type ConnectionCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

declare global {
  var __mongooseCache: ConnectionCache | undefined;
}

// Cache on globalThis so Next.js dev hot reloads reuse one connection
// instead of opening a new one on every module re-evaluation.
const cache: ConnectionCache = globalThis.__mongooseCache ?? { conn: null, promise: null };
globalThis.__mongooseCache = cache;

export function getMongoUri(): string {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.trim() === '') {
    throw new Error('MONGODB_URI is not set. Add it to the .env file in the project root.');
  }
  return uri;
}

export async function connectDb(): Promise<typeof mongoose> {
  if (cache.conn) {
    return cache.conn;
  }
  if (!cache.promise) {
    cache.promise = mongoose.connect(getMongoUri(), { bufferCommands: false });
  }
  try {
    cache.conn = await cache.promise;
  } catch (error) {
    // Allow a retry on the next request instead of caching a failed promise.
    cache.promise = null;
    throw error;
  }
  return cache.conn;
}

/** Test helper: drop the cached connection so a new URI can be used. */
export async function disconnectDb(): Promise<void> {
  cache.conn = null;
  cache.promise = null;
  await mongoose.disconnect();
}
