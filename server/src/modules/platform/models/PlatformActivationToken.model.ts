import { HydratedDocument, Schema, Types, model } from "mongoose";
import { PlatformActivationPurpose } from "../../../constants/platform";

export interface IPlatformActivationToken {
  administratorId: Types.ObjectId;
  tokenHash: string;
  purpose: typeof PlatformActivationPurpose.PLATFORM_MFA_ACTIVATION;
  expiresAt: Date;
  usedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformActivationTokenSchema = new Schema<IPlatformActivationToken>(
  {
    administratorId: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
    },
    purpose: {
      type: String,
      required: true,
      enum: [PlatformActivationPurpose.PLATFORM_MFA_ACTIVATION],
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "platform_activation_tokens",
  },
);

PlatformActivationTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 },
);

export type PlatformActivationTokenDocument =
  HydratedDocument<IPlatformActivationToken> & {
    _id: Types.ObjectId;
  };

const PlatformActivationToken = model<IPlatformActivationToken>(
  "PlatformActivationToken",
  PlatformActivationTokenSchema,
);

export default PlatformActivationToken;
