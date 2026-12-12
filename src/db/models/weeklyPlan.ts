import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { isMonday } from '../../lib/validation';

const weeklyPlanSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1 },
    weekStart: {
      type: String,
      required: true,
      validate: { validator: isMonday, message: 'weekStart must be a Monday (YYYY-MM-DD)' },
    },
    goalId: { type: Schema.Types.ObjectId, ref: 'Goal', default: null },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

weeklyPlanSchema.index({ userId: 1, weekStart: 1 });
weeklyPlanSchema.index({ goalId: 1 });

export type WeeklyPlanDoc = InferSchemaType<typeof weeklyPlanSchema> & { _id: mongoose.Types.ObjectId };

export const WeeklyPlan: Model<WeeklyPlanDoc> =
  (mongoose.models.WeeklyPlan as Model<WeeklyPlanDoc> | undefined) ??
  mongoose.model<WeeklyPlanDoc>('WeeklyPlan', weeklyPlanSchema);
