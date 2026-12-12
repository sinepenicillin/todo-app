import { connectDb } from '@/db/mongoose';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
import { Task } from '@/db/models/task';
import { User } from '@/db/models/user';

export type CollectionCounts = { goals: number; weeklyPlans: number; tasks: number };

export type AssignOwnerResult = {
  username: string;
  apply: boolean;
  /** Documents with no owner, per collection. */
  pending: CollectionCounts;
  /** Documents whose owner was set by this run (always zero on a dry run). */
  changed: CollectionCounts;
};

/**
 * Gives every ownerless goal, weekly plan and task to one user (legacy data from before login).
 * - Dry run by default: reports counts and changes nothing.
 * - Documents that already have an owner are never touched.
 * - Idempotent: a second apply finds nothing left to change.
 */
export async function assignOwner(options: { username: string; apply: boolean }): Promise<AssignOwnerResult> {
  await connectDb();
  const user = await User.findOne({ username: options.username });
  if (!user) {
    throw new Error(`No user named "${options.username}". Log in once with GitHub first, then run this again.`);
  }

  const orphan = { userId: null };
  const pending: CollectionCounts = {
    goals: await Goal.countDocuments(orphan),
    weeklyPlans: await WeeklyPlan.countDocuments(orphan),
    tasks: await Task.countDocuments(orphan),
  };

  const changed: CollectionCounts = { goals: 0, weeklyPlans: 0, tasks: 0 };
  if (options.apply) {
    changed.goals = (await Goal.updateMany(orphan, { $set: { userId: user._id } })).modifiedCount;
    changed.weeklyPlans = (await WeeklyPlan.updateMany(orphan, { $set: { userId: user._id } })).modifiedCount;
    changed.tasks = (await Task.updateMany(orphan, { $set: { userId: user._id } })).modifiedCount;
  }

  return { username: options.username, apply: options.apply, pending, changed };
}
