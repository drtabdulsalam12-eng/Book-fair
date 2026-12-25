import mongoose, { Schema, type InferSchemaType } from "mongoose";

const authorProfileSchema = new Schema(
  {
    penName: { type: String, trim: true, maxlength: 80, default: "" },
    bio: { type: String, trim: true, maxlength: 500, default: "" },
    genres: { type: [String], default: [] },
  },
  { _id: false },
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ["reader", "author", "publisher_owner", "publisher_employee", "owner"],
      default: "reader",
      required: true,
    },
    authorProfile: { type: authorProfileSchema, default: undefined },
    publisherId: { type: Schema.Types.ObjectId, ref: "Publisher", default: undefined },
    publisherPermissions: { type: [String], default: [] },
    emailVerified: { type: Boolean, default: false, required: true },
    isActive: { type: Boolean, default: true, required: true },
    tokenVersion: { type: Number, default: 0, min: 0, required: true },
  },
  { timestamps: true, versionKey: false },
);

export type UserDocument = InferSchemaType<typeof userSchema> & { _id: mongoose.Types.ObjectId };
export const User = mongoose.models.User || mongoose.model("User", userSchema);
