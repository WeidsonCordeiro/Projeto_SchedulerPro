import { HydratedDocument, Schema, Types, model } from "mongoose";
import {
  ALL_PLATFORM_PERMISSIONS,
  PlatformAdministratorStatus,
  type PlatformPermission,
} from "../../../constants/platform";

export interface IPlatformAdministrator {
  email: string;
  passwordHash: string;
  status: PlatformAdministratorStatus;
  totpSecretEncrypted?: string | null;
  permissions: PlatformPermission[];
  createdAt: Date;
  updatedAt: Date;
}

const PlatformAdministratorSchema = new Schema<IPlatformAdministrator>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    status: {
      type: String,
      enum: Object.values(PlatformAdministratorStatus),
      required: true,
      default: PlatformAdministratorStatus.PENDING_MFA,
    },
    totpSecretEncrypted: {
      type: String,
      default: null,
      select: false,
    },
    permissions: {
      type: [String],
      default: ALL_PLATFORM_PERMISSIONS,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "platform_administrators",
  },
);

export type PlatformAdministratorDocument =
  HydratedDocument<IPlatformAdministrator> & {
    _id: Types.ObjectId;
  };

const PlatformAdministrator = model<IPlatformAdministrator>(
  "PlatformAdministrator",
  PlatformAdministratorSchema,
);

export default PlatformAdministrator;
