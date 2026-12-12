import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  clearDb,
  currentTestCookie,
  jsonRequest,
  loginTestUser,
  routeParams,
  startTestDb,
  stopTestDb,
} from '../helpers/mongo';
import { createSession, deleteSession, getSessionUser, hashToken } from '@/lib/auth/session';
import { handleCallback, logout, startLogin } from '@/lib/auth/oauth';
import { User } from '@/db/models/user';
import { Session } from '@/db/models/session';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
import { Task } from '@/db/models/task';
import { GET as meGet } from '../../../app/api/me/route';
import * as goalsRoute from '../../../app/api/goals/route';
import * as plansRoute from '../../../app/api/plans/route';
import * as tasksRoute from '../../../app/api/tasks/route';
import * as taskItemRoute from '../../../app/api/tasks/[id]/route';
import * as taskStatusRoute from '../../../app/api/tasks/[id]/status/route';
import { GET as dashboardGet } from '../../../app/api/dashboard/route';

const BASE = 'http://localhost';

// Test-only OAuth settings. These are placeholders, not real credentials.
process.env.GITHUB_CLIENT_ID = 'test-client-id';
process.env.GITHUB_CLIENT_SECRET = 'test-secret-value';

beforeAll(async () => {
  await startTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

beforeEach(async () => {
  await clearDb();
});

/** Stub for GitHub's token and user endpoints. No network access. */
function githubStub(profile = { id: 42, login: 'octo', avatar_url: 'https://avatars.example/octo' }): typeof fetch {
  return (async (input: string) => {
    if (input.startsWith('https://github.com/login/oauth/access_token')) {
      return new Response(JSON.stringify({ access_token: 'gho_test' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (input === 'https://api.github.com/user') {
      return new Response(JSON.stringify(profile), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}

function tokenOf(cookie: string | null): string {
  if (!cookie) throw new Error('no test cookie');
  return cookie.split('=')[1];
}

describe('session storage (AUTH-002)', () => {
  it('stores only the SHA-256 hash of the token', async () => {
    const user = await User.create({ githubId: 7, username: 'hash', avatarUrl: 'https://a' });
    const { token } = await createSession(String(user._id));
    const doc = await Session.findOne({ userId: user._id });
    expect(doc?.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(doc)).not.toContain(token);
  });

  it('returns the user for a valid token and null for an expired one', async () => {
    const user = await User.create({ githubId: 8, username: 'fresh', avatarUrl: 'https://a' });
    const { token } = await createSession(String(user._id));
    expect((await getSessionUser(token))?.username).toBe('fresh');

    const old = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    const { token: expired } = await createSession(String(user._id), old);
    expect(await getSessionUser(expired)).toBeNull();
  });

  it('deletes the session document on logout so the token stops working', async () => {
    const user = await User.create({ githubId: 9, username: 'bye', avatarUrl: 'https://a' });
    const { token } = await createSession(String(user._id));
    await deleteSession(token);
    expect(await getSessionUser(token)).toBeNull();
    expect(await Session.countDocuments({ userId: user._id })).toBe(0);
  });

  it('has a TTL index on expiresAt', async () => {
    await Session.syncIndexes();
    const indexes = await Session.collection.indexes();
    expect(indexes.some((i) => i.key?.expiresAt === 1 && i.expireAfterSeconds === 0)).toBe(true);
  });
});

describe('OAuth routes (AUTH-004)', () => {
  it('startLogin redirects to GitHub and sets a state cookie', () => {
    const res = startLogin(new Request(`${BASE}/auth/github`));
    expect(res.status).toBe(302);
    const location = new URL(res.headers.get('location') ?? '');
    expect(`${location.origin}${location.pathname}`).toBe('https://github.com/login/oauth/authorize');
    expect(location.searchParams.get('client_id')).toBe('test-client-id');
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('oauth_state='));
    expect(cookie).toBeDefined();
    expect(cookie).toContain('HttpOnly');
  });

  it('rejects a callback whose state does not match the cookie and creates no session', async () => {
    const req = new Request(`${BASE}/auth/github/callback?code=abc&state=attacker`, {
      headers: { cookie: 'oauth_state=expected' },
    });
    const res = await handleCallback(req, githubStub());
    expect(res.headers.get('location')).toContain('/dashboard?authError=state');
    expect(await Session.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(0);
  });

  it('saves username and avatar_url, then sets an httpOnly session cookie', async () => {
    const req = new Request(`${BASE}/auth/github/callback?code=abc&state=s1`, {
      headers: { cookie: 'oauth_state=s1' },
    });
    const res = await handleCallback(req, githubStub());
    expect(res.headers.get('location')).toBe(`${BASE}/dashboard`);

    const user = await User.findOne({ githubId: 42 });
    expect(user?.username).toBe('octo');
    expect(user?.avatarUrl).toBe('https://avatars.example/octo');

    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('todo_session='));
    expect(cookie).toContain('HttpOnly');
    const token = decodeURIComponent(cookie!.split(';')[0].split('=')[1]);
    expect(await Session.countDocuments({ tokenHash: hashToken(token) })).toBe(1);
  });

  it('logout deletes the session document and expires the cookie', async () => {
    await loginTestUser('leaver', 5);
    const token = tokenOf(currentTestCookie());
    const res = await logout(jsonRequest('POST', `${BASE}/auth/logout`));
    expect(await Session.countDocuments({ tokenHash: hashToken(token) })).toBe(0);
    expect(await getSessionUser(token)).toBeNull();
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith('todo_session='));
    expect(cookie).toContain('Max-Age=0');
  });

  it('GET /api/me returns 401 without a session and the user with one', async () => {
    const anon = await meGet(jsonRequest('GET', `${BASE}/api/me`, undefined, null));
    expect(anon.status).toBe(401);

    await loginTestUser('carol', 3);
    const me = await meGet(jsonRequest('GET', `${BASE}/api/me`));
    expect(me.status).toBe(200);
    expect((await me.json()).user.username).toBe('carol');
  });
});

describe('API guard and per-user isolation (AUTH-005)', () => {
  it('returns 401 on every data route without a session', async () => {
    expect((await goalsRoute.GET(jsonRequest('GET', `${BASE}/api/goals`, undefined, null))).status).toBe(401);
    expect((await plansRoute.GET(jsonRequest('GET', `${BASE}/api/plans`, undefined, null))).status).toBe(401);
    expect((await tasksRoute.GET(jsonRequest('GET', `${BASE}/api/tasks`, undefined, null))).status).toBe(401);
    const dash = await dashboardGet(jsonRequest('GET', `${BASE}/api/dashboard`, undefined, null));
    expect(dash.status).toBe(401);
  });

  it("user B cannot read, change, or delete user A's task, and sees none of A's data", async () => {
    await loginTestUser('alice', 11);
    const cookieA = currentTestCookie();
    const created = await tasksRoute.POST(
      jsonRequest('POST', `${BASE}/api/tasks`, { title: 'alice secret', date: '2031-05-01' }, cookieA),
    );
    const taskId = (await created.json()).task.id as string;
    await goalsRoute.POST(jsonRequest('POST', `${BASE}/api/goals`, { title: 'alice goal', year: 2031 }, cookieA));

    await loginTestUser('bob', 22);
    const cookieB = currentTestCookie();
    const params = routeParams({ id: taskId });

    expect((await taskItemRoute.GET(jsonRequest('GET', `${BASE}/api/tasks/${taskId}`, undefined, cookieB), params)).status).toBe(404);
    expect(
      (await taskItemRoute.PATCH(jsonRequest('PATCH', `${BASE}/api/tasks/${taskId}`, { title: 'hijack' }, cookieB), params)).status,
    ).toBe(404);
    expect(
      (await taskStatusRoute.PATCH(jsonRequest('PATCH', `${BASE}/api/tasks/${taskId}/status`, { status: 'done' }, cookieB), params)).status,
    ).toBe(404);
    expect((await taskItemRoute.DELETE(jsonRequest('DELETE', `${BASE}/api/tasks/${taskId}`, undefined, cookieB), params)).status).toBe(404);

    const stillThere = await Task.findById(taskId);
    expect(stillThere?.title).toBe('alice secret');
    expect(stillThere?.status).toBe('todo');

    const tasksB = await (await tasksRoute.GET(jsonRequest('GET', `${BASE}/api/tasks?date=2031-05-01`, undefined, cookieB))).json();
    expect(tasksB.tasks).toEqual([]);
    const goalsB = await (await goalsRoute.GET(jsonRequest('GET', `${BASE}/api/goals?year=2031`, undefined, cookieB))).json();
    expect(goalsB.goals).toEqual([]);
    const dashB = await dashboardGet(jsonRequest('GET', `${BASE}/api/dashboard?date=2031-05-01`, undefined, cookieB));
    expect((await dashB.json()).dashboard.daily.total).toBe(0);
  });

  it("user B cannot link a task to user A's plan", async () => {
    await loginTestUser('alice2', 12);
    const cookieA = currentTestCookie();
    const planRes = await plansRoute.POST(
      jsonRequest('POST', `${BASE}/api/plans`, { title: 'alice week', weekStart: '2031-05-05' }, cookieA),
    );
    const planId = (await planRes.json()).plan.id as string;

    await loginTestUser('bob2', 13);
    const cookieB = currentTestCookie();
    const res = await tasksRoute.POST(
      jsonRequest('POST', `${BASE}/api/tasks`, { title: 'bob task', date: '2031-05-06', planId }, cookieB),
    );
    expect(res.status).toBe(404);
    expect(await Task.countDocuments({ title: 'bob task' })).toBe(0);
  });

  it('new documents are stamped with the caller userId', async () => {
    const { userId } = await loginTestUser('owner', 14);
    await tasksRoute.POST(jsonRequest('POST', `${BASE}/api/tasks`, { title: 'mine', date: '2031-06-01' }));
    await plansRoute.POST(jsonRequest('POST', `${BASE}/api/plans`, { title: 'mine', weekStart: '2031-06-02' }));
    await goalsRoute.POST(jsonRequest('POST', `${BASE}/api/goals`, { title: 'mine', year: 2031 }));
    expect(await Task.countDocuments({ userId })).toBe(1);
    expect(await WeeklyPlan.countDocuments({ userId })).toBe(1);
    expect(await Goal.countDocuments({ userId })).toBe(1);
  });
});
