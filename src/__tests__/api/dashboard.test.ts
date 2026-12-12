import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearDb, currentTestCookie, loginTestUser, startTestDb, stopTestDb } from '../helpers/mongo';
import { GET } from '../../../app/api/dashboard/route';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
import { Task } from '@/db/models/task';
import { addDays, mondayOf } from '@/lib/dates';

const DATE = '2031-03-05';
const WEEK = mondayOf(DATE);

beforeAll(async () => {
  await startTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

let userId = '';

beforeEach(async () => {
  await clearDb();
  ({ userId } = await loginTestUser());
});

async function fetchDashboard(date: string, cookie: string | null = currentTestCookie()) {
  const headers: Record<string, string> = cookie ? { cookie } : {};
  const res = await GET(new Request(`http://localhost/api/dashboard?date=${date}`, { headers }));
  return { status: res.status, body: await res.json() };
}

/**
 * Fixture:
 * - goal G (2031) with plan P1 (this week, linked to G): 2 linked tasks on DATE (1 done, 1 todo)
 * - plan P2 (this week, no goal): 1 linked task on the next day, status doing
 * - 1 unlinked task on DATE, done
 */
async function seed() {
  const goal = await Goal.create({ title: '책 30권 읽기', year: 2031, userId });
  const p1 = await WeeklyPlan.create({ title: '독서 주간', weekStart: WEEK, goalId: goal._id, userId });
  const p2 = await WeeklyPlan.create({ title: '잡무 주간', weekStart: WEEK, goalId: null, userId });
  await Task.create({ title: 'a', date: DATE, status: 'done', planId: p1._id, userId });
  await Task.create({ title: 'b', date: DATE, status: 'todo', planId: p1._id, userId });
  await Task.create({ title: 'c', date: addDays(DATE, 1), status: 'doing', planId: p2._id, userId });
  await Task.create({ title: 'free', date: DATE, status: 'done', planId: null, userId });
  return { goal, p1, p2 };
}

describe('GET /api/dashboard', () => {
  it('rejects a malformed date with 400', async () => {
    const { status } = await fetchDashboard('2031-3-5');
    expect(status).toBe(400);
  });

  it('computes yearly progress over the goal\'s linked tasks only', async () => {
    await seed();
    const { status, body } = await fetchDashboard(DATE);
    expect(status).toBe(200);
    expect(body.dashboard.year).toBe(2031);
    // Goal G owns P1 only: 1 done of 2 linked tasks. P2 and the unlinked task are excluded.
    expect(body.dashboard.yearly.total).toEqual({ total: 2, done: 1, percent: 50 });
    expect(body.dashboard.yearly.goals).toHaveLength(1);
    expect(body.dashboard.yearly.goals[0]).toMatchObject({
      title: '책 30권 읽기',
      subtitle: '주간 계획 1개',
      progress: { total: 2, done: 1, percent: 50 },
    });
  });

  it('computes weekly totals and per-plan progress for the week of the date', async () => {
    await seed();
    const { body } = await fetchDashboard(DATE);
    const week = body.dashboard.weekly;
    expect(week.weekStart).toBe(WEEK);
    expect(week.weekEnd).toBe(addDays(WEEK, 6));
    // P1 (2 tasks, 1 done) + P2 (1 task, not done) = 3 linked tasks, 1 done.
    expect(week.total).toEqual({ total: 3, done: 1, percent: 33 });

    const byTitle = Object.fromEntries(week.plans.map((p: { title: string }) => [p.title, p]));
    expect(byTitle['독서 주간']).toMatchObject({
      subtitle: '책 30권 읽기',
      progress: { total: 2, done: 1, percent: 50 },
    });
    expect(byTitle['잡무 주간']).toMatchObject({
      subtitle: null,
      progress: { total: 1, done: 0, percent: 0 },
    });
  });

  it('counts every task on the date by status, including unlinked ones', async () => {
    await seed();
    const { body } = await fetchDashboard(DATE);
    const daily = body.dashboard.daily;
    // On DATE: a (done), b (todo), free (done, unlinked). The "doing" task is on the next day.
    expect(daily.total).toBe(3);
    expect(daily.byStatus).toEqual({ todo: 1, doing: 0, done: 2 });
    expect(daily.percent).toBe(67);
  });

  it('returns zeros for a date with no data', async () => {
    const { body } = await fetchDashboard('2031-12-01');
    expect(body.dashboard.yearly.total).toEqual({ total: 0, done: 0, percent: 0 });
    expect(body.dashboard.weekly.plans).toEqual([]);
    expect(body.dashboard.daily).toMatchObject({ total: 0, percent: 0 });
  });
});
