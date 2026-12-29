import { HydratedDocument, Schema, Types, model } from "mongoose";

export const ReentryRequestStatus = {
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const;

export type ReentryRequestStatus =
  (typeof ReentryRequestStatus)[keyof typeof ReentryRequestStatus];

export interface IReentryRequest {
  companyId: Types.ObjectId;
  requestedBy: Types.ObjectId;
  status: ReentryRequestStatus;
  decidedBy?: Types.ObjectId | null;
  decidedAt?: Date | null;
  decisionReason?: string | null;
  newSubscriptionId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ReentryRequestSchema = new Schema<IReentryRequest>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: Object.values(ReentryRequestStatus),
      default: ReentryRequestStatus.PENDING,
    },
    decidedBy: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      default: null,
    },
    decidedAt: { type: Date, default: null },
    decisionReason: { type: String, default: null, trim: true },
    newSubscriptionId: {
      type: Schema.Types.ObjectId,
      ref: "Subscription",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "reentry_requests",
  },
);

ReentryRequestSchema.index(
  { companyId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: ReentryRequestStatus.PENDING },
  },
);
ReentryRequestSchema.index({ status: 1, createdAt: -1 });

export type ReentryRequestDocument = HydratedDocument<IReentryRequest> & {
  _id: Types.ObjectId;
};

const ReentryRequest = model<IReentryRequest>(
  "ReentryRequest",
  ReentryRequestSchema,
);

export default ReentryRequest;
