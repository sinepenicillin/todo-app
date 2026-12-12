import { z } from 'zod';
import { TASK_STATUSES, isIsoDate, isMonday, isObjectIdString, isNonBlank } from './validation';

const title = z
  .string()
  .refine(isNonBlank, { message: 'Title is required' })
  .transform((s) => s.trim());

const objectId = z.string().refine(isObjectIdString, { message: 'Invalid id' });

const isoDate = z.string().refine(isIsoDate, { message: 'Date must be a valid YYYY-MM-DD value' });

const mondayDate = z.string().refine(isMonday, { message: 'weekStart must be a Monday (YYYY-MM-DD)' });

const year = z.number().int().min(1900).max(2999);

export const goalCreateSchema = z.object({
  title,
  year,
});

export const goalUpdateSchema = z
  .object({
    title: title.optional(),
    year: year.optional(),
  })
  .strict();

export const planCreateSchema = z.object({
  title,
  weekStart: mondayDate,
  goalId: objectId.nullable().optional(),
});

export const planUpdateSchema = z
  .object({
    title: title.optional(),
    weekStart: mondayDate.optional(),
    goalId: objectId.nullable().optional(),
  })
  .strict();

export const taskCreateSchema = z
  .object({
    title,
    date: isoDate,
    planId: objectId.nullable().optional(),
  })
  .strict();

export const taskUpdateSchema = z
  .object({
    title: title.optional(),
    date: isoDate.optional(),
    planId: objectId.nullable().optional(),
  })
  .strict();

export const statusUpdateSchema = z
  .object({
    status: z.enum(TASK_STATUSES),
  })
  .strict();

export type GoalCreateInput = z.infer<typeof goalCreateSchema>;
export type GoalUpdateInput = z.infer<typeof goalUpdateSchema>;
export type PlanCreateInput = z.infer<typeof planCreateSchema>;
export type PlanUpdateInput = z.infer<typeof planUpdateSchema>;
export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;
