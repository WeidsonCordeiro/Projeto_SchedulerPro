import { HydratedDocument, Schema, Types, model } from "mongoose";

export interface IPlatformSession {
  administratorId: Types.ObjectId;
  sessionStartedAt: Date;
  lastActivityAt: Date;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformSessionSchema = new Schema<IPlatformSession>(
  {
    administratorId: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      required: true,
    },
    sessionStartedAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    lastActivityAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    revokedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "platform_sessions",
  },
);

PlatformSessionSchema.index({ administratorId: 1 });
PlatformSessionSchema.index({ revokedAt: 1 });

export type PlatformSessionDocument = HydratedDocument<IPlatformSession> & {
  _id: Types.ObjectId;
};

const PlatformSession = model<IPlatformSession>(
  "PlatformSession",
  PlatformSessionSchema,
);

export default PlatformSession;
