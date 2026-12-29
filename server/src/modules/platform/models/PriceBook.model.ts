import { HydratedDocument, Schema, Types, model } from "mongoose";
import {
  CommercialCountry,
  CommercialCurrency,
  PLAN_CODE_BARBEARIA,
} from "../../../constants/platform";

export interface IPriceBook {
  planCode: string;
  country: CommercialCountry;
  currency: CommercialCurrency;
  founderAmount: number;
  standardAmount: number;
  active: boolean;
  validFrom: Date;
  validTo?: Date | null;
  updatedBy?: Types.ObjectId | null;
  reason?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const PriceBookSchema = new Schema<IPriceBook>(
  {
    planCode: {
      type: String,
      required: true,
      default: PLAN_CODE_BARBEARIA,
    },
    country: {
      type: String,
      enum: Object.values(CommercialCountry),
      required: true,
    },
    currency: {
      type: String,
      enum: Object.values(CommercialCurrency),
      required: true,
    },
    founderAmount: { type: Number, required: true, min: 0 },
    standardAmount: { type: Number, required: true, min: 0 },
    active: { type: Boolean, required: true, default: true },
    validFrom: { type: Date, required: true, default: () => new Date() },
    validTo: { type: Date, default: null },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      default: null,
    },
    reason: { type: String, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "price_books",
  },
);

PriceBookSchema.index(
  { planCode: 1, country: 1 },
  {
    unique: true,
    partialFilterExpression: { active: true },
  },
);

export type PriceBookDocument = HydratedDocument<IPriceBook> & {
  _id: Types.ObjectId;
};

const PriceBook = model<IPriceBook>("PriceBook", PriceBookSchema);

export default PriceBook;
