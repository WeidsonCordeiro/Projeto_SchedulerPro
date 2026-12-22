import { HydratedDocument, Schema, Types, model } from "mongoose";
import {
  CURRENT_SUBSCRIPTION_STATUSES,
  SubscriptionStatus,
} from "../../../constants/platform";

export interface ISubscription {
  companyId: Types.ObjectId;
  status: SubscriptionStatus;
  timezone: string;
  trialStartedAt?: Date | null;
  trialEndsAt?: Date | null;
  billingAnchorDay?: number | null;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  agreedAmount?: number | null;
  currency?: string | null;
  founder: boolean;
  cancellationRequestedAt?: Date | null;
  cancelEffectiveAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionSchema = new Schema<ISubscription>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(SubscriptionStatus),
      required: true,
    },
    timezone: {
      type: String,
      required: true,
    },
    trialStartedAt: { type: Date, default: null },
    trialEndsAt: { type: Date, default: null },
    billingAnchorDay: { type: Number, default: null },
    currentPeriodStart: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },
    agreedAmount: { type: Number, default: null },
    currency: { type: String, default: null },
    founder: { type: Boolean, default: false },
    cancellationRequestedAt: { type: Date, default: null },
    cancelEffectiveAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "subscriptions",
  },
);

SubscriptionSchema.index(
  { companyId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: CURRENT_SUBSCRIPTION_STATUSES },
    },
  },
);

export type SubscriptionDocument = HydratedDocument<ISubscription> & {
  _id: Types.ObjectId;
};

const Subscription = model<ISubscription>("Subscription", SubscriptionSchema);

export default Subscription;
