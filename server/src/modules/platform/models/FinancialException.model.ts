import { HydratedDocument, Schema, Types, model } from "mongoose";

export interface IFinancialException {
  companyId: Types.ObjectId;
  reason: string;
  actorId: Types.ObjectId;
  startsAt: Date;
  expiresAt: Date;
  closedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const FinancialExceptionSchema = new Schema<IFinancialException>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    reason: { type: String, required: true },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      required: true,
    },
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    closedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "financial_exceptions",
  },
);

FinancialExceptionSchema.index({ companyId: 1, expiresAt: -1 });
FinancialExceptionSchema.index(
  { companyId: 1 },
  {
    unique: true,
    partialFilterExpression: { closedAt: null },
  },
);

export type FinancialExceptionDocument =
  HydratedDocument<IFinancialException> & {
    _id: Types.ObjectId;
  };

const FinancialException = model<IFinancialException>(
  "FinancialException",
  FinancialExceptionSchema,
);

export default FinancialException;
