import { connectDb } from '@/db/mongoose';
import { Goal } from '@/db/models/goal';
import { WeeklyPlan } from '@/db/models/weeklyPlan';
import { Task } from '@/db/models/task';
import { addDays, mondayOf } from '@/lib/dates';
import { computeWeeklyProgress, percentOf, type Progress } from '@/lib/progress';
import { TASK_STATUSES, type TaskStatus } from '@/lib/validation';

export type ProgressRow = {
  id: string;
  title: string;
  subtitle: string | null;
  progress: Progress;
};

export type DashboardData = {
  date: string;
  year: number;
  yearly: { total: Progress; goals: ProgressRow[] };
  weekly: { weekStart: string; weekEnd: string; total: Progress; plans: ProgressRow[] };
  daily: { date: string; total: number; byStatus: Record<TaskStatus, number>; percent: number };
};

/**
 * Dashboard for one user, relative to a reference date:
 * - yearly: each of the user's goals in the date's year
 * - weekly: the user's plans for the Monday-start week containing the date
 * - daily: the user's tasks on the date, counted by status (unlinked included)
 */
export async function getDashboard(userId: string, date: string): Promise<DashboardData> {
  await connectDb();
  const year = Number(date.slice(0, 4));
  const weekStart = mondayOf(date);
  const weekEnd = addDays(weekStart, 6);

  const goals = await Goal.find({ userId, year }).sort({ createdAt: 1 });
  const goalIds = goals.map((g) => g._id);

  // Plans that belong to a goal of this year, or to the selected week.
  const plans = await WeeklyPlan.find({
    userId,
    $or: [{ goalId: { $in: goalIds } }, { weekStart }],
  });
  const planIds = plans.map((p) => p._id);

  const referencedGoalIds = [
    ...new Set(
      plans
        .map((p) => p.goalId)
        .filter((x) => x !== null && x !== undefined)
        .map(String),
    ),
  ];
  const referencedGoals = referencedGoalIds.length === 0 ? [] : await Goal.find({ _id: { $in: referencedGoalIds }, userId });
  const goalTitle = new Map(referencedGoals.map((g) => [String(g._id), g.title]));

  const tasks = planIds.length === 0 ? [] : await Task.find({ planId: { $in: planIds }, userId }).select('planId status');
  const taskRows = tasks.map((t) => ({ planId: String(t.planId), status: t.status }));

  const planGoal = new Map<string, string>();
  for (const p of plans) {
    if (p.goalId) planGoal.set(String(p._id), String(p.goalId));
  }
  const weekPlanIds = new Set(plans.filter((p) => p.weekStart === weekStart).map((p) => String(p._id)));

  // Yearly
  const yearlyRows = taskRows.filter((r) => planGoal.has(r.planId));
  const goalRows: ProgressRow[] = goals.map((g) => {
    const gid = String(g._id);
    const planCount = plans.filter((p) => p.goalId && String(p.goalId) === gid).length;
    return {
      id: gid,
      title: g.title,
      subtitle: `주간 계획 ${planCount}개`,
      progress: computeWeeklyProgress(taskRows.filter((r) => planGoal.get(r.planId) === gid)),
    };
  });

  // Weekly
  const weekPlanRows: ProgressRow[] = plans
    .filter((p) => p.weekStart === weekStart)
    .map((p) => {
      const pid = String(p._id);
      return {
        id: pid,
        title: p.title,
        subtitle: p.goalId ? (goalTitle.get(String(p.goalId)) ?? null) : null,
        progress: computeWeeklyProgress(taskRows.filter((r) => r.planId === pid)),
      };
    });

  // Daily: all of the user's tasks on the date, including unlinked ones.
  const dayTasks = await Task.find({ userId, date }).select('status');
  const byStatus = Object.fromEntries(TASK_STATUSES.map((s) => [s, 0])) as Record<TaskStatus, number>;
  for (const t of dayTasks) {
    byStatus[t.status] += 1;
  }

  return {
    date,
    year,
    yearly: { total: computeWeeklyProgress(yearlyRows), goals: goalRows },
    weekly: {
      weekStart,
      weekEnd,
      total: computeWeeklyProgress(taskRows.filter((r) => weekPlanIds.has(r.planId))),
      plans: weekPlanRows,
    },
    daily: {
      date,
      total: dayTasks.length,
      byStatus,
      percent: percentOf(byStatus.done, dayTasks.length),
    },
  };
}
