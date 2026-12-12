import type { TaskStatus } from './validation';

export type ProgressTask = {
  planId: string | null | undefined;
  status: TaskStatus;
};

export type Progress = {
  total: number;
  done: number;
  percent: number;
};

/** round(done / total * 100), or 0 when there is nothing to count. */
export function percentOf(done: number, total: number): number {
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

/**
 * Progress over linked tasks only.
 * - Tasks without a plan (planId null/undefined) are excluded from both counts (AC-10).
 * - percent = 0 when there are no linked tasks; otherwise round(done / total * 100) (AC-9).
 *
 * This is the single place where progress is computed. API routes and the UI
 * both use it, so the numbers cannot drift apart.
 */
export function computeWeeklyProgress(tasks: ProgressTask[]): Progress {
  let total = 0;
  let done = 0;
  for (const task of tasks) {
    if (task.planId === null || task.planId === undefined) {
      continue;
    }
    total += 1;
    if (task.status === 'done') {
      done += 1;
    }
  }
  return { total, done, percent: percentOf(done, total) };
}
