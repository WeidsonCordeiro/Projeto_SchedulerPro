import { HydratedDocument, Schema, model } from "mongoose";

export const SUBSCRIPTION_STATUS_SCHEDULER_LOCK_KEY = "subscription-status";

export interface IPlatformSchedulerLock {
  key: string;
  leaseUntil?: Date | null;
  owner?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformSchedulerLockSchema = new Schema<IPlatformSchedulerLock>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    leaseUntil: { type: Date, default: null },
    owner: { type: String, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "platform_scheduler_locks",
  },
);

export type PlatformSchedulerLockDocument =
  HydratedDocument<IPlatformSchedulerLock>;

const PlatformSchedulerLock = model<IPlatformSchedulerLock>(
  "PlatformSchedulerLock",
  PlatformSchedulerLockSchema,
);

export default PlatformSchedulerLock;
