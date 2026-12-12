import { connectDb } from '@/db/mongoose';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
import { Task, type TaskDoc } from '@/db/models/task';
import { HttpError, notFound } from '@/lib/http';
import { idOf, toTaskDTO, type TaskDTO } from '@/lib/serialize';
import type { TaskStatus } from '@/lib/validation';
import type { TaskCreateInput, TaskUpdateInput } from '@/lib/schemas';

/** A task plus its upstream context, so the UI can show plan and goal names (AC-4). */
export type TaskWithContext = TaskDTO & {
  plan: { id: string; title: string; weekStart: string } | null;
  goal: { id: string; title: string } | null;
};

async function withContext(userId: string, docs: TaskDoc[]): Promise<TaskWithContext[]> {
  const planIds = [...new Set(docs.map((d) => idOf(d.planId)).filter((x): x is string => x !== null))];
  const plans = planIds.length === 0 ? [] : await WeeklyPlan.find({ _id: { $in: planIds }, userId });
  const goalIds = [...new Set(plans.map((p) => idOf(p.goalId)).filter((x): x is string => x !== null))];
  const goals = goalIds.length === 0 ? [] : await Goal.find({ _id: { $in: goalIds }, userId });

  const planMap = new Map(plans.map((p) => [String(p._id), p]));
  const goalMap = new Map(goals.map((g) => [String(g._id), g]));

  return docs.map((doc) => {
    const dto = toTaskDTO(doc);
    const plan = dto.planId ? planMap.get(dto.planId) : undefined;
    const goalId = plan ? idOf(plan.goalId) : null;
    const goal = goalId ? goalMap.get(goalId) : undefined;
    return {
      ...dto,
      plan: plan ? { id: String(plan._id), title: plan.title, weekStart: plan.weekStart } : null,
      goal: goal ? { id: String(goal._id), title: goal.title } : null,
    };
  });
}

export async function listTasks(
  userId: string,
  filter: { date?: string; planId?: string; unlinked?: boolean },
): Promise<TaskWithContext[]> {
  await connectDb();
  const query: Record<string, unknown> = { userId };
  if (filter.date) query.date = filter.date;
  if (filter.planId) query.planId = filter.planId;
  if (filter.unlinked) query.planId = null;
  const docs = await Task.find(query).sort({ date: 1, createdAt: 1 });
  return withContext(userId, docs);
}

export async function getTask(userId: string, id: string): Promise<TaskWithContext> {
  await connectDb();
  const doc = await Task.findOne({ _id: id, userId });
  if (!doc) {
    throw notFound('Task');
  }
  const [result] = await withContext(userId, [doc]);
  return result;
}

/** A plan link must point at one of the caller's plans; null means "unlink". */
async function assertPlanOwned(userId: string, planId: string | null | undefined): Promise<void> {
  if (planId === null || planId === undefined) {
    return;
  }
  const exists = await WeeklyPlan.exists({ _id: planId, userId });
  if (!exists) {
    throw new HttpError(404, 'Weekly plan not found for planId');
  }
}

/** New tasks always start as `todo` (AC-5). */
export async function createTask(userId: string, input: TaskCreateInput): Promise<TaskWithContext> {
  await connectDb();
  await assertPlanOwned(userId, input.planId);
  const doc = await Task.create({
    title: input.title,
    date: input.date,
    status: 'todo',
    planId: input.planId ?? null,
    userId,
  });
  const [result] = await withContext(userId, [doc]);
  return result;
}

export async function updateTask(userId: string, id: string, patch: TaskUpdateInput): Promise<TaskWithContext> {
  await connectDb();
  if (patch.planId !== undefined) {
    await assertPlanOwned(userId, patch.planId);
  }
  const doc = await Task.findOneAndUpdate({ _id: id, userId }, patch, { new: true, runValidators: true });
  if (!doc) {
    throw notFound('Task');
  }
  const [result] = await withContext(userId, [doc]);
  return result;
}

export async function setTaskStatus(userId: string, id: string, status: TaskStatus): Promise<TaskWithContext> {
  await connectDb();
  const doc = await Task.findOneAndUpdate({ _id: id, userId }, { status }, { new: true, runValidators: true });
  if (!doc) {
    throw notFound('Task');
  }
  const [result] = await withContext(userId, [doc]);
  return result;
}

export async function deleteTask(userId: string, id: string): Promise<void> {
  await connectDb();
  const result = await Task.deleteOne({ _id: id, userId });
  if (result.deletedCount === 0) {
    throw notFound('Task');
  }
}
