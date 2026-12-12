import { connectDb } from '@/db/mongoose';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
import { Task } from '@/db/models/task';
import { HttpError, notFound } from '@/lib/http';
import { toPlanDTO, type PlanDTO } from '@/lib/serialize';
import { computeWeeklyProgress, type Progress } from '@/lib/progress';
import type { PlanCreateInput, PlanUpdateInput } from '@/lib/schemas';

export async function listPlans(
  userId: string,
  filter: { weekStart?: string; goalId?: string },
): Promise<PlanDTO[]> {
  await connectDb();
  const query: Record<string, unknown> = { userId };
  if (filter.weekStart) query.weekStart = filter.weekStart;
  if (filter.goalId) query.goalId = filter.goalId;
  const docs = await WeeklyPlan.find(query).sort({ weekStart: 1, createdAt: 1 });
  return docs.map(toPlanDTO);
}

export async function getPlan(userId: string, id: string): Promise<PlanDTO> {
  await connectDb();
  const doc = await WeeklyPlan.findOne({ _id: id, userId });
  if (!doc) {
    throw notFound('Weekly plan');
  }
  return toPlanDTO(doc);
}

/** A goal link must point at one of the caller's goals; null means "unlink". */
async function assertGoalOwned(userId: string, goalId: string | null | undefined): Promise<void> {
  if (goalId === null || goalId === undefined) {
    return;
  }
  const exists = await Goal.exists({ _id: goalId, userId });
  if (!exists) {
    throw new HttpError(404, 'Goal not found for goalId');
  }
}

export async function createPlan(userId: string, input: PlanCreateInput): Promise<PlanDTO> {
  await connectDb();
  await assertGoalOwned(userId, input.goalId);
  const doc = await WeeklyPlan.create({
    title: input.title,
    weekStart: input.weekStart,
    goalId: input.goalId ?? null,
    userId,
  });
  return toPlanDTO(doc);
}

export async function updatePlan(userId: string, id: string, patch: PlanUpdateInput): Promise<PlanDTO> {
  await connectDb();
  if (patch.goalId !== undefined) {
    await assertGoalOwned(userId, patch.goalId);
  }
  const doc = await WeeklyPlan.findOneAndUpdate({ _id: id, userId }, patch, { new: true, runValidators: true });
  if (!doc) {
    throw notFound('Weekly plan');
  }
  return toPlanDTO(doc);
}

/** Deletes a weekly plan. Linked tasks are kept and only unlinked (unlink first, then delete). */
export async function deletePlan(userId: string, id: string): Promise<void> {
  await connectDb();
  const plan = await WeeklyPlan.findOne({ _id: id, userId });
  if (!plan) {
    throw notFound('Weekly plan');
  }
  await Task.updateMany({ planId: plan._id, userId }, { $set: { planId: null } });
  await WeeklyPlan.deleteOne({ _id: plan._id, userId });
}

export async function getPlanProgress(userId: string, id: string): Promise<Progress> {
  await connectDb();
  const plan = await WeeklyPlan.findOne({ _id: id, userId });
  if (!plan) {
    throw notFound('Weekly plan');
  }
  const tasks = await Task.find({ planId: plan._id, userId }).select('planId status');
  return computeWeeklyProgress(tasks.map((t) => ({ planId: String(plan._id), status: t.status })));
}
