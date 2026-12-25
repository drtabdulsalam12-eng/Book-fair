import mongoose, { Schema } from "mongoose";
const publisherSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true },
    description: { type: String, default: "", maxlength: 1200 },
    contactEmail: { type: String, required: true, lowercase: true },
    website: { type: String, default: "" },
    address: { type: String, default: "" },
    latitude: { type: Number, min: -90, max: 90, default: null },
    longitude: { type: Number, min: -180, max: 180, default: null },
    boothHall: { type: String, default: "" },
    boothNumber: { type: String, default: "" },
    documents: { type: [String], default: [] },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected", "suspended"],
      default: "pending",
      index: true,
    },
    rejectionReason: { type: String, default: "" },
  },
  { timestamps: true },
);
const inviteSchema = new Schema(
  {
    publisherId: { type: Schema.Types.ObjectId, ref: "Publisher", required: true },
    email: { type: String, required: true, lowercase: true },
    name: { type: String, required: true },
    permissions: { type: [String], default: [] },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
inviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const bookSchema = new Schema(
  {
    publisherId: { type: Schema.Types.ObjectId, ref: "Publisher", index: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    authorName: { type: String, required: true, trim: true, maxlength: 120 },
    authorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    language: { type: String, required: true, trim: true, maxlength: 60 },
    translatorName: { type: String, default: "", trim: true, maxlength: 120 },
    isTranslated: { type: Boolean, default: false },
    pageCount: { type: Number, min: 1, required: true },
    boothHall: { type: String, default: "" },
    boothNumber: { type: String, default: "" },
    description: { type: String, default: "", maxlength: 3000 },
    category: { type: String, default: "عام" },
    coverUrl: { type: String, default: "" },
    price: { type: Number, min: 0, required: true },
    stock: { type: Number, min: 0, default: 0 },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true },
);
const postSchema = new Schema(
  {
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    publisherId: { type: Schema.Types.ObjectId, ref: "Publisher", default: null },
    bookId: { type: Schema.Types.ObjectId, ref: "Book", default: null },
    kind: { type: String, enum: ["post", "quote", "announcement", "review"], default: "post" },
    title: { type: String, default: "", maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 1800 },
    quoteSource: { type: String, default: "", maxlength: 180 },
    likes: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
    saves: { type: [{ type: Schema.Types.ObjectId, ref: "User" }], default: [] },
  },
  { timestamps: true },
);
const commentSchema = new Schema(
  {
    postId: { type: Schema.Types.ObjectId, ref: "Post", required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    parentId: { type: Schema.Types.ObjectId, ref: "Comment", default: null },
    body: { type: String, required: true, trim: true, maxlength: 700 },
  },
  { timestamps: true },
);
const followSchema = new Schema(
  {
    followerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    publisherId: { type: Schema.Types.ObjectId, ref: "Publisher", default: null },
  },
  { timestamps: true },
);
followSchema.index({ followerId: 1, targetUserId: 1, publisherId: 1 }, { unique: true });
const orderSchema = new Schema(
  {
    buyerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    publisherId: { type: Schema.Types.ObjectId, ref: "Publisher", required: true, index: true },
    items: {
      type: [
        {
          bookId: { type: Schema.Types.ObjectId, ref: "Book", required: true },
          title: String,
          quantity: { type: Number, min: 1, required: true },
          unitPrice: { type: Number, min: 0, required: true },
        },
      ],
      required: true,
    },
    fulfillment: { type: String, enum: ["pickup", "cod"], required: true },
    status: {
      type: String,
      enum: ["placed", "accepted", "ready", "out_for_delivery", "delivered", "received", "cancelled"],
      default: "placed",
    },
    total: { type: Number, min: 0, required: true },
    buyerNote: { type: String, default: "", maxlength: 500 },
    receivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
const notificationSchema = new Schema(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: ["new_order", "order_update"], required: true },
    title: { type: String, required: true, maxlength: 140 },
    body: { type: String, required: true, maxlength: 400 },
    relatedId: { type: Schema.Types.ObjectId, default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
);
notificationSchema.index({ recipientId: 1, createdAt: -1 });
const cartSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: "Book", required: true },
    quantity: { type: Number, min: 1, max: 10, default: 1 },
  },
  { timestamps: true },
);
cartSchema.index({ userId: 1, bookId: 1 }, { unique: true });
const shelfSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    bookId: { type: Schema.Types.ObjectId, ref: "Book", required: true },
    status: { type: String, enum: ["wishlist", "reading", "completed", "owned"], default: "wishlist" },
    sourceOrderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
  },
  { timestamps: true },
);
shelfSchema.index({ userId: 1, bookId: 1 }, { unique: true });
export const Publisher = mongoose.models.Publisher || mongoose.model("Publisher", publisherSchema);
export const EmployeeInvite =
  mongoose.models.EmployeeInvite || mongoose.model("EmployeeInvite", inviteSchema);
export const Book = mongoose.models.Book || mongoose.model("Book", bookSchema);
export const Post = mongoose.models.Post || mongoose.model("Post", postSchema);
export const Comment = mongoose.models.Comment || mongoose.model("Comment", commentSchema);
export const Follow = mongoose.models.Follow || mongoose.model("Follow", followSchema);
export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
export const ShelfEntry = mongoose.models.ShelfEntry || mongoose.model("ShelfEntry", shelfSchema);
export const Notification =
  mongoose.models.Notification || mongoose.model("Notification", notificationSchema);
export const CartEntry = mongoose.models.CartEntry || mongoose.model("CartEntry", cartSchema);
