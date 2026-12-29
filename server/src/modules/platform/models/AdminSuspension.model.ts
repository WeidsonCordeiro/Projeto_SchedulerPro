import { HydratedDocument, Schema, Types, model } from "mongoose";

export interface IAdminSuspension {
  companyId: Types.ObjectId;
  reason: string;
  actorId: Types.ObjectId;
  startedAt: Date;
  endedAt?: Date | null;
  endedBy?: Types.ObjectId | null;
  endReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const AdminSuspensionSchema = new Schema<IAdminSuspension>(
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
    startedAt: { type: Date, required: true, default: () => new Date() },
    endedAt: { type: Date, default: null },
    endedBy: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      default: null,
    },
    endReason: { type: String, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "admin_suspensions",
  },
);

AdminSuspensionSchema.index(
  { companyId: 1 },
  {
    unique: true,
    partialFilterExpression: { endedAt: null },
  },
);
AdminSuspensionSchema.index({ companyId: 1, startedAt: -1 });

export type AdminSuspensionDocument = HydratedDocument<IAdminSuspension> & {
  _id: Types.ObjectId;
};

const AdminSuspension = model<IAdminSuspension>(
  "AdminSuspension",
  AdminSuspensionSchema,
);

export default AdminSuspension;
