import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { TASK_STATUSES, isIsoDate } from '../../lib/validation';

const taskSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1 },
    date: {
      type: String,
      required: true,
      validate: { validator: isIsoDate, message: 'date must be a valid YYYY-MM-DD value' },
    },
    status: { type: String, enum: TASK_STATUSES, required: true, default: 'todo' },
    planId: { type: Schema.Types.ObjectId, ref: 'WeeklyPlan', default: null },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

taskSchema.index({ userId: 1, date: 1 });
taskSchema.index({ planId: 1 });

export type TaskDoc = InferSchemaType<typeof taskSchema> & { _id: mongoose.Types.ObjectId };

export const Task: Model<TaskDoc> =
  (mongoose.models.Task as Model<TaskDoc> | undefined) ?? mongoose.model<TaskDoc>('Task', taskSchema);
