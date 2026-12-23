import { HydratedDocument, Schema, Types, model } from "mongoose";

export interface IPlatformAudit {
  actorId?: Types.ObjectId | null;
  actorKind?: "platform_administrator" | "tenant_user" | null;
  companyId?: Types.ObjectId | null;
  operation: string;
  at: Date;
  reason?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformAuditSchema = new Schema<IPlatformAudit>(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    actorKind: {
      type: String,
      enum: ["platform_administrator", "tenant_user"],
      default: null,
    },
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      default: null,
    },
    operation: {
      type: String,
      required: true,
    },
    at: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    reason: {
      type: String,
      default: null,
    },
    before: {
      type: Schema.Types.Mixed,
      default: null,
    },
    after: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "platform_audits",
  },
);

PlatformAuditSchema.index({ at: -1 });
PlatformAuditSchema.index({ actorId: 1, at: -1 });
PlatformAuditSchema.index({ companyId: 1, at: -1 });

export type PlatformAuditDocument = HydratedDocument<IPlatformAudit> & {
  _id: Types.ObjectId;
};

const PlatformAudit = model<IPlatformAudit>(
  "PlatformAudit",
  PlatformAuditSchema,
);

export default PlatformAudit;
