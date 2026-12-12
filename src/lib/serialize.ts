import type { Types } from 'mongoose';
import type { GoalDoc } from '../db/models/goal';
import type { WeeklyPlanDoc } from '../db/models/weeklyPlan';
import type { TaskDoc } from '../db/models/task';

export type GoalDTO = { id: string; title: string; year: number };
export type PlanDTO = { id: string; title: string; weekStart: string; goalId: string | null };
export type TaskDTO = {
  id: string;
  title: string;
  date: string;
  status: 'todo' | 'doing' | 'done';
  planId: string | null;
};

export function idOf(value: Types.ObjectId | string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return String(value);
}

export function toGoalDTO(doc: GoalDoc): GoalDTO {
  return { id: String(doc._id), title: doc.title, year: doc.year };
}

export function toPlanDTO(doc: WeeklyPlanDoc): PlanDTO {
  return {
    id: String(doc._id),
    title: doc.title,
    weekStart: doc.weekStart,
    goalId: idOf(doc.goalId),
  };
}

export function toTaskDTO(doc: TaskDoc): TaskDTO {
  return {
    id: String(doc._id),
    title: doc.title,
    date: doc.date,
    status: doc.status,
    planId: idOf(doc.planId),
  };
}
