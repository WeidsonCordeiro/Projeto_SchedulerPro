import { HydratedDocument, Schema, Types, model } from "mongoose";

export interface IPlatformInitialAdmin {
  key: "global";
  consumedAt?: Date | null;
  administratorId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformInitialAdminSchema = new Schema<IPlatformInitialAdmin>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "global",
    },
    consumedAt: {
      type: Date,
      default: null,
    },
    administratorId: {
      type: Schema.Types.ObjectId,
      ref: "PlatformAdministrator",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: "platform_initial_admin",
  },
);

export type PlatformInitialAdminDocument = HydratedDocument<IPlatformInitialAdmin> & {
  _id: Types.ObjectId;
};

const PlatformInitialAdmin = model<IPlatformInitialAdmin>(
  "PlatformInitialAdmin",
  PlatformInitialAdminSchema,
);

export default PlatformInitialAdmin;
