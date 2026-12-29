import { HydratedDocument, Schema, Types, model } from "mongoose";
import {
  CURRENT_SUBSCRIPTION_STATUSES,
  CommercialCountry,
  CommercialCurrency,
  PriceKind,
  SubscriptionStatus,
} from "../../../constants/platform";

export interface ISubscription {
  companyId: Types.ObjectId;
  status: SubscriptionStatus;
  timezone: string;
  country?: CommercialCountry | null;
  trialStartedAt?: Date | null;
  trialEndsAt?: Date | null;
  billingAnchorDay?: number | null;
  billingAnchorAt?: Date | null;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  graceEndsAt?: Date | null;
  agreedAmount?: number | null;
  currency?: CommercialCurrency | string | null;
  priceKind?: PriceKind | null;
  founder: boolean;
  founderEligible: boolean;
  cancellationRequestedAt?: Date | null;
  cancelEffectiveAt?: Date | null;
  trialExtensionDays: number;
  trialExtensions: Array<{
    days: number;
    reason: string;
    administratorId: Types.ObjectId;
    extendedAt: Date;
    previousTrialEndsAt: Date;
    newTrialEndsAt: Date;
  }>;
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
    country: {
      type: String,
      enum: Object.values(CommercialCountry),
      default: null,
    },
    trialStartedAt: { type: Date, default: null },
    trialEndsAt: { type: Date, default: null },
    billingAnchorDay: { type: Number, default: null },
    billingAnchorAt: { type: Date, default: null },
    currentPeriodStart: { type: Date, default: null },
    currentPeriodEnd: { type: Date, default: null },
    graceEndsAt: { type: Date, default: null },
    agreedAmount: { type: Number, default: null },
    currency: { type: String, default: null },
    priceKind: {
      type: String,
      enum: Object.values(PriceKind),
      default: null,
    },
    founder: { type: Boolean, default: false },
    founderEligible: { type: Boolean, default: true },
    cancellationRequestedAt: { type: Date, default: null },
    cancelEffectiveAt: { type: Date, default: null },
    trialExtensionDays: { type: Number, default: 0 },
    trialExtensions: {
      type: [
        {
          days: { type: Number, required: true },
          reason: { type: String, required: true },
          administratorId: {
            type: Schema.Types.ObjectId,
            ref: "PlatformAdministrator",
            required: true,
          },
          extendedAt: { type: Date, required: true },
          previousTrialEndsAt: { type: Date, required: true },
          newTrialEndsAt: { type: Date, required: true },
        },
      ],
      default: [],
    },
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
