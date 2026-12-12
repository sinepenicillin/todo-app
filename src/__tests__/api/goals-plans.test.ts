import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearDb, jsonRequest, loginTestUser, routeParams, startTestDb, stopTestDb } from '../helpers/mongo';
import * as goalsRoute from '../../../app/api/goals/route';
import * as goalItemRoute from '../../../app/api/goals/[id]/route';
import * as goalProgressRoute from '../../../app/api/goals/[id]/progress/route';
import * as plansRoute from '../../../app/api/plans/route';
import * as planItemRoute from '../../../app/api/plans/[id]/route';
import * as planProgressRoute from '../../../app/api/plans/[id]/progress/route';
import * as tasksRoute from '../../../app/api/tasks/route';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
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

async function createGoal(title = 'Read 24 books', year = 2026): Promise<string> {
  const res = await goalsRoute.POST(jsonRequest('POST', `${BASE}/goals`, { title, year }));
  expect(res.status).toBe(201);
  return (await res.json()).goal.id;
}

async function createPlan(body: Record<string, unknown>): Promise<string> {
  const res = await plansRoute.POST(jsonRequest('POST', `${BASE}/plans`, body));
  expect(res.status).toBe(201);
  return (await res.json()).plan.id;
}

async function createTask(body: Record<string, unknown>): Promise<string> {
  const res = await tasksRoute.POST(jsonRequest('POST', `${BASE}/tasks`, body));
  expect(res.status).toBe(201);
  return (await res.json()).task.id;
}

describe('goal CRUD (M1)', () => {
  it('rejects a blank goal title with 400', async () => {
    const res = await goalsRoute.POST(jsonRequest('POST', `${BASE}/goals`, { title: '  ', year: 2026 }));
    expect(res.status).toBe(400);
  });

  it('creates, reads, updates and deletes a goal', async () => {
    const id = await createGoal();

    const got = await goalItemRoute.GET(jsonRequest('GET', `${BASE}/goals/${id}`), routeParams({ id }));
    expect((await got.json()).goal.title).toBe('Read 24 books');

    const patched = await goalItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/goals/${id}`, { title: 'Read 30 books' }),
      routeParams({ id }),
    );
    expect((await patched.json()).goal.title).toBe('Read 30 books');

    const deleted = await goalItemRoute.DELETE(jsonRequest('DELETE', `${BASE}/goals/${id}`), routeParams({ id }));
    expect(deleted.status).toBe(204);
    expect(await Goal.countDocuments({ _id: id })).toBe(0);
  });

  it('returns 400 for a malformed id instead of hitting the database', async () => {
    const res = await goalItemRoute.GET(jsonRequest('GET', `${BASE}/goals/nope`), routeParams({ id: 'nope' }));
    expect(res.status).toBe(400);
  });
});

describe('weekly plan CRUD (M1)', () => {
  it('rejects a weekStart that is not a Monday with 400 (AC-12)', async () => {
    const res = await plansRoute.POST(
      jsonRequest('POST', `${BASE}/plans`, { title: 'Week', weekStart: '2026-12-13' }),
    );
    expect(res.status).toBe(400);
  });

  it('accepts a Monday weekStart', async () => {
    const id = await createPlan({ title: 'Week', weekStart: '2026-12-14' });
    expect(id).toMatch(/^[a-f\d]{24}$/);
  });

  it('updates and deletes a plan', async () => {
    const id = await createPlan({ title: 'Week', weekStart: '2026-12-14' });
    const patched = await planItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/plans/${id}`, { title: 'Week 51' }),
      routeParams({ id }),
    );
    expect((await patched.json()).plan.title).toBe('Week 51');

    const deleted = await planItemRoute.DELETE(jsonRequest('DELETE', `${BASE}/plans/${id}`), routeParams({ id }));
    expect(deleted.status).toBe(204);
  });
});

describe('linking and cascade behavior (M2, AC-11)', () => {
  it('links a plan to a goal and unlinks it with null', async () => {
    const goalId = await createGoal();
    const planId = await createPlan({ title: 'Week', weekStart: '2026-12-14' });

    const linked = await planItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/plans/${planId}`, { goalId }),
      routeParams({ id: planId }),
    );
    expect((await linked.json()).plan.goalId).toBe(goalId);

    const unlinked = await planItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/plans/${planId}`, { goalId: null }),
      routeParams({ id: planId }),
    );
    expect((await unlinked.json()).plan.goalId).toBeNull();
  });

  it('returns 404 when linking a plan to a goal that does not exist', async () => {
    const planId = await createPlan({ title: 'Week', weekStart: '2026-12-14' });
    const res = await planItemRoute.PATCH(
      jsonRequest('PATCH', `${BASE}/plans/${planId}`, { goalId: '66a000000000000000000000' }),
      routeParams({ id: planId }),
    );
    expect(res.status).toBe(404);
  });

  it('deleting a goal keeps its plans and sets their goalId to null', async () => {
    const goalId = await createGoal();
    const planId = await createPlan({ title: 'Week', weekStart: '2026-12-14', goalId });

    const res = await goalItemRoute.DELETE(jsonRequest('DELETE', `${BASE}/goals/${goalId}`), routeParams({ id: goalId }));
    expect(res.status).toBe(204);

    const plan = await WeeklyPlan.findById(planId);
    expect(plan).not.toBeNull();
    expect(plan?.goalId).toBeNull();
  });

  it('deleting a plan keeps its tasks and sets their planId to null', async () => {
    const planId = await createPlan({ title: 'Week', weekStart: '2026-12-14' });
    const taskId = await createTask({ title: 'Write draft', date: '2026-12-15', planId });

    const res = await planItemRoute.DELETE(jsonRequest('DELETE', `${BASE}/plans/${planId}`), routeParams({ id: planId }));
    expect(res.status).toBe(204);

    const task = await Task.findById(taskId);
    expect(task).not.toBeNull();
    expect(task?.planId).toBeNull();
  });
});

describe('progress endpoints (M3)', () => {
  it('returns plan progress from linked tasks only', async () => {
    const planId = await createPlan({ title: 'Week', weekStart: '2026-12-14' });
    const t1 = await createTask({ title: 'A', date: '2026-12-14', planId });
    await createTask({ title: 'B', date: '2026-12-15', planId });
    await createTask({ title: 'Unlinked', date: '2026-12-15' });

    await Task.updateOne({ _id: t1 }, { status: 'done' });

    const res = await planProgressRoute.GET(
      jsonRequest('GET', `${BASE}/plans/${planId}/progress`),
      routeParams({ id: planId }),
    );
    expect((await res.json()).progress).toEqual({ total: 2, done: 1, percent: 50 });
  });

  it('returns goal progress aggregated over its plans', async () => {
    const goalId = await createGoal();
    const planA = await createPlan({ title: 'W1', weekStart: '2026-12-07', goalId });
    const planB = await createPlan({ title: 'W2', weekStart: '2026-12-14', goalId });
    const a1 = await createTask({ title: 'a1', date: '2026-12-08', planId: planA });
    await createTask({ title: 'b1', date: '2026-12-15', planId: planB });
    await Task.updateOne({ _id: a1 }, { status: 'done' });

    const res = await goalProgressRoute.GET(
      jsonRequest('GET', `${BASE}/goals/${goalId}/progress`),
      routeParams({ id: goalId }),
    );
    expect((await res.json()).progress).toEqual({ total: 2, done: 1, percent: 50 });
  });

  it('reports 0% for a plan with no tasks', async () => {
    const planId = await createPlan({ title: 'Empty', weekStart: '2026-12-14' });
    const res = await planProgressRoute.GET(
      jsonRequest('GET', `${BASE}/plans/${planId}/progress`),
      routeParams({ id: planId }),
    );
    expect((await res.json()).progress).toEqual({ total: 0, done: 0, percent: 0 });
  });
});
