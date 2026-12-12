import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearDb, startTestDb, stopTestDb } from '../helpers/mongo';
import { assignOwner } from '@/lib/migrations/assignOwner';
import { User } from '@/db/models/user';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
import { Task } from '@/db/models/task';
import { Types } from 'mongoose';

beforeAll(async () => {
  await startTestDb();
});

afterAll(async () => {
  await stopTestDb();
});

beforeEach(async () => {
  await clearDb();
});

/** Legacy data: two ownerless documents per collection, plus one document that already has an owner. */
async function seedLegacy() {
  const alice = await User.create({ githubId: 100, username: 'alice', avatarUrl: 'https://a' });
  const other = new Types.ObjectId();
  await Goal.create({ title: 'old goal', year: 2030 });
  await Goal.create({ title: 'owned goal', year: 2030, userId: other });
  await WeeklyPlan.create({ title: 'old plan', weekStart: '2030-01-07' });
  await WeeklyPlan.create({ title: 'owned plan', weekStart: '2030-01-07', userId: other });
  await Task.create({ title: 'old task', date: '2030-01-08', status: 'todo' });
  await Task.create({ title: 'old task 2', date: '2030-01-09', status: 'done' });
  await Task.create({ title: 'owned task', date: '2030-01-09', status: 'todo', userId: other });
  return { alice, other };
}

describe('assign-owner migration (AUTH-006)', () => {
  it('dry run reports counts and changes nothing', async () => {
    await seedLegacy();
    const result = await assignOwner({ username: 'alice', apply: false });
    expect(result.pending).toEqual({ goals: 1, weeklyPlans: 1, tasks: 2 });
    expect(result.changed).toEqual({ goals: 0, weeklyPlans: 0, tasks: 0 });
    expect(await Task.countDocuments({ userId: null })).toBe(2);
  });

  it('apply gives ownerless documents to the user and leaves owned documents alone', async () => {
    const { alice, other } = await seedLegacy();
    const result = await assignOwner({ username: 'alice', apply: true });
    expect(result.changed).toEqual({ goals: 1, weeklyPlans: 1, tasks: 2 });

    expect(await Goal.countDocuments({ userId: null })).toBe(0);
    expect(await WeeklyPlan.countDocuments({ userId: null })).toBe(0);
    expect(await Task.countDocuments({ userId: null })).toBe(0);

    expect(await Task.countDocuments({ userId: alice._id })).toBe(2);
    expect(await Task.countDocuments({ userId: other })).toBe(1);
    expect(await Goal.countDocuments({ userId: other })).toBe(1);
  });

  it('a second apply changes nothing (idempotent)', async () => {
    await seedLegacy();
    await assignOwner({ username: 'alice', apply: true });
    const again = await assignOwner({ username: 'alice', apply: true });
    expect(again.pending).toEqual({ goals: 0, weeklyPlans: 0, tasks: 0 });
    expect(again.changed).toEqual({ goals: 0, weeklyPlans: 0, tasks: 0 });
  });

  it('an unknown username fails and changes nothing', async () => {
    await seedLegacy();
    await expect(assignOwner({ username: 'nobody', apply: true })).rejects.toThrow(/No user named "nobody"/);
    expect(await Task.countDocuments({ userId: null })).toBe(2);
  });
});
