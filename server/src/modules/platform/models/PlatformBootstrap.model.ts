import { HydratedDocument, Schema, Types, model } from "mongoose";

export interface IPlatformBootstrap {
  key: "global";
  consumedAt?: Date | null;
  administratorId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const PlatformBootstrapSchema = new Schema<IPlatformBootstrap>(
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
    collection: "platform_bootstrap",
  },
);

export type PlatformBootstrapDocument = HydratedDocument<IPlatformBootstrap> & {
  _id: Types.ObjectId;
};

const PlatformBootstrap = model<IPlatformBootstrap>(
  "PlatformBootstrap",
  PlatformBootstrapSchema,
);

export default PlatformBootstrap;
