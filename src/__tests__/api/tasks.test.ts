import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearDb, jsonRequest, loginTestUser, routeParams, startTestDb, stopTestDb } from '../helpers/mongo';
import * as tasksRoute from '../../../app/api/tasks/route';
import * as taskItemRoute from '../../../app/api/tasks/[id]/route';
import * as statusRoute from '../../../app/api/tasks/[id]/status/route';
import * as goalsRoute from '../../../app/api/goals/route';
import * as plansRoute from '../../../app/api/plans/route';
import { Task } from '@/db/models/task';

const BASE = 'http://localhost/api';

beforeAll(async () => {
  await startTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

beforeEach(async () => {
  await clearDb();
  await loginTestUser();
});

async function post(route: { POST: (r: Request) => Promise<Response> }, path: string, body: unknown) {
  const res = await route.POST(jsonRequest('POST', `${BASE}${path}`, body));
  return { status: res.status, json: await res.json() };
}

describe('task CRUD (M1, AC-1, AC-2, AC-5)', () => {
  it('rejects a blank title with 400 and stores nothing (AC-1)', async () => {
    const res = await tasksRoute.POST(
      jsonRequest('POST', `${BASE}/tasks`, { title: '   ', date: '2026-12-14' }),
    );
    expect(res.status).toBe(400);
    expect(await Task.countDocuments()).toBe(0);
  });

  it('creates a task with status todo regardless of input (AC-5)', async () => {
    const { status, json } = await post(tasksRoute, '/tasks', { title: 'Draft', date: '2026-12-14' });
    expect(status).toBe(201);
    expect(json.task.status).toBe('todo');
    expect(json.task.planId).toBeNull();
  });

  it('rejects a client-supplied status on create', async () => {
    const { status } = await post(tasksRoute, '/tasks', { title: 'x', date: '2026-12-14', status: 'done' });
    expect(status).toBe(400);
  });

  it('lists only tasks for the requested date (AC-13 data)', async () => {
    await post(tasksRoute, '/tasks', { title: 'mon', date: '2026-12-14' });
    await post(tasksRoute, '/tasks', { title: 'tue', date: '2026-12-15' });

    const res = await tasksRoute.GET(jsonRequest('GET', `${BASE}/tasks?date=2026-12-15`));
    const { tasks } = await res.json();
    expect(tasks.map((t: { title: string }) => t.title)).toEqual(['tue']);
  });

  it('edits title and date and the change persists on the next read (AC-2)', async () => {
    const created = await post(tasksRoute, '/tasks', { title: 'Old', date: '2026-12-14' });
    const id = created.json.task.id;

    const patched = await taskItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/tasks/${id}`, { title: 'New', date: '2026-12-16' }),
      routeParams({ id }),
    );
    expect(patched.status).toBe(200);

    const got = await taskItemRoute.GET(jsonRequest('GET', `${BASE}/tasks/${id}`), routeParams({ id }));
    const { task } = await got.json();
    expect(task.title).toBe('New');
    expect(task.date).toBe('2026-12-16');
  });

  it('deletes a task', async () => {
    const created = await post(tasksRoute, '/tasks', { title: 'Gone', date: '2026-12-14' });
    const id = created.json.task.id;
    const res = await taskItemRoute.DELETE(jsonRequest('DELETE', `${BASE}/tasks/${id}`), routeParams({ id }));
    expect(res.status).toBe(204);
    expect(await Task.countDocuments({ _id: id })).toBe(0);
  });
});

describe('structure linking and context (M2, AC-3, AC-4)', () => {
  async function setupChain() {
    const goal = await post(goalsRoute, '/goals', { title: 'Run a marathon', year: 2026 });
    const plan = await post(plansRoute, '/plans', {
      title: 'Long run week',
      weekStart: '2026-12-14',
      goalId: goal.json.goal.id,
    });
    return { goalId: goal.json.goal.id as string, planId: plan.json.plan.id as string };
  }

  it('links a task to a plan and unlinks it with null (AC-3)', async () => {
    const { planId } = await setupChain();
    const created = await post(tasksRoute, '/tasks', { title: 'Run 10k', date: '2026-12-15' });
    const id = created.json.task.id;

    const linked = await taskItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/tasks/${id}`, { planId }),
      routeParams({ id }),
    );
    expect((await linked.json()).task.planId).toBe(planId);

    const unlinked = await taskItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/tasks/${id}`, { planId: null }),
      routeParams({ id }),
    );
    expect((await unlinked.json()).task.planId).toBeNull();
  });

  it('returns the plan and goal names in the task detail (AC-4)', async () => {
    const { planId, goalId } = await setupChain();
    const created = await post(tasksRoute, '/tasks', { title: 'Run 10k', date: '2026-12-15', planId });
    const id = created.json.task.id;

    const res = await taskItemRoute.GET(jsonRequest('GET', `${BASE}/tasks/${id}`), routeParams({ id }));
    const { task } = await res.json();
    expect(task.plan).toEqual({ id: planId, title: 'Long run week', weekStart: '2026-12-14' });
    expect(task.goal).toEqual({ id: goalId, title: 'Run a marathon' });
  });

  it('returns 404 when linking a task to a plan that does not exist', async () => {
    const created = await post(tasksRoute, '/tasks', { title: 'x', date: '2026-12-15' });
    const id = created.json.task.id;
    const res = await taskItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/tasks/${id}`, { planId: '66a000000000000000000000' }),
      routeParams({ id }),
    );
    expect(res.status).toBe(404);
  });

  it('filters unlinked tasks when unlinked=true (US-009)', async () => {
    const { planId } = await setupChain();
    await post(tasksRoute, '/tasks', { title: 'linked', date: '2026-12-15', planId });
    await post(tasksRoute, '/tasks', { title: 'free', date: '2026-12-15' });

    const res = await tasksRoute.GET(jsonRequest('GET', `${BASE}/tasks?unlinked=true`));
    const { tasks } = await res.json();
    expect(tasks.map((t: { title: string }) => t.title)).toEqual(['free']);
  });
});

describe('status endpoint (M4 API, AC-6 data path)', () => {
  it('moves a task between todo, doing and done', async () => {
    const created = await post(tasksRoute, '/tasks', { title: 'Move me', date: '2026-12-14' });
    const id = created.json.task.id;

    for (const status of ['doing', 'done', 'todo']) {
      const res = await statusRoute.PATCH(
        jsonRequest('PATCH', `${BASE}/tasks/${id}/status`, { status }),
        routeParams({ id }),
      );
      expect(res.status).toBe(200);
      expect((await res.json()).task.status).toBe(status);
    }
  });

  it('rejects a status outside the three columns with 400', async () => {
    const created = await post(tasksRoute, '/tasks', { title: 'x', date: '2026-12-14' });
    const id = created.json.task.id;
    const res = await statusRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/tasks/${id}/status`, { status: 'archived' }),
      routeParams({ id }),
    );
    expect(res.status).toBe(400);
  });
});
