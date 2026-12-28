import { HydratedDocument, Schema, Types, model } from "mongoose";
import {
  CommercialCurrency,
  PaymentMethod,
  PaymentStatus,
} from "../../../constants/platform";

export interface IPayment {
  companyId: Types.ObjectId;
  subscriptionId: Types.ObjectId;
  amount: number;
  currency: CommercialCurrency;
  method: PaymentMethod;
  reference?: string | null;
  status: PaymentStatus;
  submittedAt: Date;
  submittedBy?: Types.ObjectId | null;
  confirmedAt?: Date | null;
  rejectedAt?: Date | null;
  administratorId?: Types.ObjectId | null;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  idempotencyKey: string;
  requestFingerprint: string;
  note?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    subscriptionId: {
      type: Schema.Types.ObjectId,
      ref: "Subscription",
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    currency: {
      type: String,
      enum: Object.values(CommercialCurrency),
      required: true,
    },
    method: {
      type: String,
      enum: Object.values(PaymentMethod),
      required: true,
    },
    reference: { type: String, default: null },
    status: {
      type: String,
      enum: Object.values(PaymentStatus),
      required: true,
    },
    submittedAt: { type: Date, required: true, default: () => new Date() },
    submittedBy: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    confirmedAt: { type: Date, default: null },
    rejectedAt: { type: Date, default: null },
    administratorId: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      default: null,
    },
    periodStart: { type: Date, default: null },
    periodEnd: { type: Date, default: null },
    idempotencyKey: { type: String, required: true },
    requestFingerprint: { type: String, required: true },
    note: { type: String, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "payments",
  },
);

PaymentSchema.index({ idempotencyKey: 1 }, { unique: true });
PaymentSchema.index(
  { subscriptionId: 1, periodStart: 1 },
  {
    unique: true,
    partialFilterExpression: { status: PaymentStatus.CONFIRMED },
  },
);
PaymentSchema.index(
  { subscriptionId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: PaymentStatus.SUBMITTED },
  },
);

export type PaymentDocument = HydratedDocument<IPayment> & {
  _id: Types.ObjectId;
};

const Payment = model<IPayment>("Payment", PaymentSchema);

export default Payment;
