import { HydratedDocument, Schema, Types, model } from "mongoose";

export interface IPlatformNotification {
  recipientType: "platform_administrator";
  recipientId: Types.ObjectId;
  eventType: string;
  milestoneKey: string;
  status: "pending" | "sent";
  sentAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformNotificationSchema = new Schema<IPlatformNotification>(
  {
    recipientType: {
      type: String,
      required: true,
      enum: ["platform_administrator"],
    },
    recipientId: {
      type: Schema.Types.ObjectId,
      required: true,
      ref: "PlatformAdministrator",
    },
    eventType: {
      type: String,
      required: true,
    },
    milestoneKey: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      required: true,
      enum: ["pending", "sent"],
      default: "sent",
    },
    sentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "platform_notifications",
  },
);

PlatformNotificationSchema.index(
  { recipientType: 1, recipientId: 1, eventType: 1, milestoneKey: 1 },
  { unique: true },
);

export type PlatformNotificationDocument =
  HydratedDocument<IPlatformNotification> & {
    _id: Types.ObjectId;
  };

const PlatformNotification = model<IPlatformNotification>(
  "PlatformNotification",
  PlatformNotificationSchema,
);

export default PlatformNotification;
