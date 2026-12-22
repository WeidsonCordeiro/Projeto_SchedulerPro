import { HydratedDocument, Schema, Types, model } from "mongoose";

export interface IPlatformSettings {
  key: "global";
  requireCompanyApproval: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformSettingsSchema = new Schema<IPlatformSettings>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "global",
    },
    requireCompanyApproval: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "platform_settings",
  },
);

export type PlatformSettingsDocument = HydratedDocument<IPlatformSettings> & {
  _id: Types.ObjectId;
};

const PlatformSettings = model<IPlatformSettings>(
  "PlatformSettings",
  PlatformSettingsSchema,
);

export default PlatformSettings;
