import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const goalSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 1 },
    year: {
      type: Number,
      required: true,
      validate: { validator: Number.isInteger, message: 'year must be an integer' },
    },
    // Owner. Null only for legacy documents created before login existed (see scripts/assign-owner.ts).
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

goalSchema.index({ userId: 1, year: 1 });

export type GoalDoc = InferSchemaType<typeof goalSchema> & { _id: mongoose.Types.ObjectId };

export const Goal: Model<GoalDoc> =
  (mongoose.models.Goal as Model<GoalDoc> | undefined) ?? mongoose.model<GoalDoc>('Goal', goalSchema);
