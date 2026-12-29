import { HydratedDocument, Schema, Types, model } from "mongoose";
import {
  OperationRequestStatus,
  OperationRequestType,
} from "../../../constants/platform";

export interface IOperationRequest {
  companyId: Types.ObjectId;
  type: OperationRequestType;
  status: OperationRequestStatus;
  requestedBy: Types.ObjectId;
  reason?: string | null;
  decidedBy?: Types.ObjectId | null;
  decidedAt?: Date | null;
  decisionReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const OperationRequestSchema = new Schema<IOperationRequest>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },
    type: {
      type: String,
      required: true,
      enum: Object.values(OperationRequestType),
    },
    status: {
      type: String,
      required: true,
      enum: Object.values(OperationRequestStatus),
      default: OperationRequestStatus.PENDING,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reason: {
      type: String,
      default: null,
      trim: true,
    },
    decidedBy: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      default: null,
    },
    decidedAt: {
      type: Date,
      default: null,
    },
    decisionReason: {
      type: String,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "operation_requests",
  },
);

OperationRequestSchema.index({ companyId: 1, createdAt: -1 });
OperationRequestSchema.index({ status: 1, createdAt: -1 });
OperationRequestSchema.index(
  { companyId: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: { status: OperationRequestStatus.PENDING },
  },
);

export type OperationRequestDocument = HydratedDocument<IOperationRequest> & {
  _id: Types.ObjectId;
};

const OperationRequest = model<IOperationRequest>(
  "OperationRequest",
  OperationRequestSchema,
);

export default OperationRequest;
