import { HydratedDocument, Schema, Types, model } from "mongoose";
import { FOUNDER_MAX_SLOTS } from "../../../constants/platform";

export interface IFounderAssignment {
  companyId: Types.ObjectId;
  subscriptionId: Types.ObjectId;
  paymentId: Types.ObjectId;
  assignedAt: Date;
}

export interface IFounderCounter {
  key: "global";
  usedSlots: number;
  maxSlots: number;
  assignments: IFounderAssignment[];
  createdAt: Date;
  updatedAt: Date;
}

const FounderCounterSchema = new Schema<IFounderCounter>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "global",
    },
    usedSlots: { type: Number, required: true, default: 0, min: 0 },
    maxSlots: { type: Number, required: true, default: FOUNDER_MAX_SLOTS },
    assignments: {
      type: [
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
          paymentId: {
            type: Schema.Types.ObjectId,
            ref: "Payment",
            required: true,
          },
          assignedAt: { type: Date, required: true },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "founder_counters",
  },
);

export type FounderCounterDocument = HydratedDocument<IFounderCounter> & {
  _id: Types.ObjectId;
};

const FounderCounter = model<IFounderCounter>(
  "FounderCounter",
  FounderCounterSchema,
);

export default FounderCounter;
