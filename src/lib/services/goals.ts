import { connectDb } from '@/db/mongoose';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
import { Task } from '@/db/models/task';
import { notFound } from '@/lib/http';
import { toGoalDTO, type GoalDTO } from '@/lib/serialize';
import { computeWeeklyProgress, type Progress } from '@/lib/progress';
import type { GoalCreateInput, GoalUpdateInput } from '@/lib/schemas';

// Every query is limited to the caller's userId. Another user's id is reported as not found.

export async function listGoals(userId: string, year?: number): Promise<GoalDTO[]> {
  await connectDb();
  const docs = await Goal.find(year === undefined ? { userId } : { userId, year }).sort({ year: 1, createdAt: 1 });
  return docs.map(toGoalDTO);
}

export async function getGoal(userId: string, id: string): Promise<GoalDTO> {
  await connectDb();
  const doc = await Goal.findOne({ _id: id, userId });
  if (!doc) {
    throw notFound('Goal');
  }
  return toGoalDTO(doc);
}

export async function createGoal(userId: string, input: GoalCreateInput): Promise<GoalDTO> {
  await connectDb();
  const doc = await Goal.create({ title: input.title, year: input.year, userId });
  return toGoalDTO(doc);
}

export async function updateGoal(userId: string, id: string, patch: GoalUpdateInput): Promise<GoalDTO> {
  await connectDb();
  const doc = await Goal.findOneAndUpdate({ _id: id, userId }, patch, { new: true, runValidators: true });
  if (!doc) {
    throw notFound('Goal');
  }
  return toGoalDTO(doc);
}

/**
 * Deletes a goal. Child weekly plans are kept and only unlinked (PRD assumption).
 * Unlink children first, then delete the parent (no transactions on standalone mongod).
 */
export async function deleteGoal(userId: string, id: string): Promise<void> {
  await connectDb();
  const goal = await Goal.findOne({ _id: id, userId });
  if (!goal) {
    throw notFound('Goal');
  }
  await WeeklyPlan.updateMany({ goalId: goal._id, userId }, { $set: { goalId: null } });
  await Goal.deleteOne({ _id: goal._id, userId });
}

/** Goal progress = done ÷ total over all tasks in the goal's weekly plans. */
export async function getGoalProgress(userId: string, id: string): Promise<Progress> {
  await connectDb();
  const goal = await Goal.findOne({ _id: id, userId });
  if (!goal) {
    throw notFound('Goal');
  }
  const planIds = (await WeeklyPlan.find({ goalId: goal._id, userId }).select('_id')).map((p) => p._id);
  const tasks =
    planIds.length === 0 ? [] : await Task.find({ planId: { $in: planIds }, userId }).select('planId status');
  return computeWeeklyProgress(tasks.map((t) => ({ planId: t.planId ? String(t.planId) : null, status: t.status })));
}
