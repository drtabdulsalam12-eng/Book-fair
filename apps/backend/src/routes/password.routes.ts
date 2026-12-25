import { randomBytes } from "node:crypto";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { z } from "zod";
import { User } from "../models/User.js";
import { EmailVerificationToken } from "../models/EmailVerificationToken.js";
import {
  Book,
  CartEntry,
  Comment,
  EmployeeInvite,
  Follow,
  Notification,
  Order,
  Post,
  Publisher,
  ShelfEntry,
} from "../models/Workspace.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import { requireAuth, type AuthRequest } from "../middleware/requireAuth.js";
import {
  issuePasswordResetCode,
  validatePasswordResetCode,
  PASSWORD_CODE_MAX_ATTEMPTS,
} from "../services/passwordReset.service.js";

export const passwordRouter = Router();

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "محاولات كثيرة. انتظر قليلًا وجرّب مرة أخرى." } },
});

const emailSchema = z.object({ email: z.string().trim().email().max(254) });
const resetPasswordSchema = z.object({
  email: z.string().trim().email().max(254),
  code: z.string().regex(/^\d{6}$/, "كود التحقق لازم يكون 6 أرقام."),
  newPassword: z.string().min(8).max(72),
});
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8).max(72),
  code: z.string().regex(/^\d{6}$/),
});
const requestCodeSchema = z.object({ currentPassword: z.string().min(1).max(72) });
const invalidCodeResponse = {
  error: { code: "INVALID_OR_EXPIRED_CODE", message: "كود التحقق غير صحيح أو انتهت صلاحيته." },
};

async function completePasswordChange(
  userId: string,
  challengeId: mongoose.Types.ObjectId,
  codeHash: string,
  newPassword: string,
) {
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const consumed = await PasswordResetToken.findOneAndUpdate(
        {
          _id: challengeId,
          userId,
          codeHash,
          expiresAt: { $gt: now },
          usedAt: null,
          attempts: { $lt: PASSWORD_CODE_MAX_ATTEMPTS },
        },
        { $set: { usedAt: now } },
        { returnDocument: "after", session },
      );
      if (!consumed) throw new Error("PASSWORD_CHALLENGE_ALREADY_USED");

      const updated = await User.updateOne(
        { _id: userId, isActive: true, emailVerified: true },
        { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
        { session },
      );
      if (updated.modifiedCount !== 1) throw new Error("USER_UPDATE_FAILED");

      await PasswordResetToken.deleteMany({ userId }, { session });
    });
  } finally {
    await session.endSession();
  }
}

passwordRouter.post("/forgot-password", passwordLimiter, async (req, res, next) => {
  try {
    const parsed = emailSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: { code: "VALIDATION_ERROR", message: "اكتب بريدًا إلكترونيًا صحيحًا." } });

    const user = await User.findOne({
      email: parsed.data.email.toLowerCase(),
      isActive: true,
      emailVerified: true,
    });
    if (user) {
      try {
        await issuePasswordResetCode(user.id, user.email);
      } catch (error) {
        // Do not reveal whether the account exists or whether mail delivery succeeded.
        if (!(error instanceof Error && error.message === "PASSWORD_CODE_COOLDOWN")) {
          console.error("Password reset email could not be issued:", error);
        }
      }
    }
    return res.json({ message: "لو البريد مسجل في BOOKVERSE، هيوصلك كود استعادة كلمة المرور." });
  } catch (error) {
    next(error);
  }
});

passwordRouter.post("/reset-password", passwordLimiter, async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "راجع البيانات." },
      });

    const user = await User.findOne({
      email: parsed.data.email.toLowerCase(),
      isActive: true,
      emailVerified: true,
    });
    if (!user) return res.status(400).json(invalidCodeResponse);

    const challenge = await validatePasswordResetCode(user.id, parsed.data.code);
    if (!challenge) return res.status(400).json(invalidCodeResponse);

    try {
      await completePasswordChange(
        user.id,
        challenge.challengeId,
        challenge.codeHash,
        parsed.data.newPassword,
      );
    } catch (error) {
      if (error instanceof Error && error.message === "PASSWORD_CHALLENGE_ALREADY_USED")
        return res.status(400).json(invalidCodeResponse);
      throw error;
    }

    return res.json({ message: "تم تغيير كلمة المرور بنجاح. سجّل الدخول بكلمة المرور الجديدة." });
  } catch (error) {
    next(error);
  }
});

passwordRouter.post(
  "/change-password/request-code",
  passwordLimiter,
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const parsed = requestCodeSchema.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({ error: { code: "VALIDATION_ERROR", message: "أدخل كلمة المرور الحالية بشكل صحيح." } });

      const user = await User.findById(req.auth?.userId).select("+passwordHash");
      if (!user || !user.isActive || !user.emailVerified)
        return res.status(401).json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح." } });

      if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
        return res
          .status(401)
          .json({ error: { code: "INVALID_CURRENT_PASSWORD", message: "كلمة المرور الحالية غير صحيحة." } });
      }

      await issuePasswordResetCode(user.id, user.email);
      return res.json({ message: "تم إرسال كود التحقق إلى بريدك الإلكتروني. صلاحيته 10 دقائق." });
    } catch (error) {
      if (error instanceof Error && error.message === "PASSWORD_CODE_COOLDOWN") {
        return res
          .status(429)
          .json({ error: { code: "PASSWORD_CODE_COOLDOWN", message: "انتظر دقيقة قبل طلب كود جديد." } });
      }
      next(error);
    }
  },
);

const deleteAccountRequestSchema = z.object({ currentPassword: z.string().min(1).max(72) });
const deleteAccountConfirmSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  code: z.string().regex(/^\d{6}$/),
  confirmation: z.literal("DELETE"),
});

passwordRouter.post(
  "/delete-account/request-code",
  passwordLimiter,
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const parsed = deleteAccountRequestSchema.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({ error: { code: "VALIDATION_ERROR", message: "أدخل كلمة المرور الحالية." } });
      const user = await User.findById(req.auth?.userId).select("+passwordHash");
      if (!user || !user.isActive || !user.emailVerified)
        return res.status(401).json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح." } });
      if (await Publisher.exists({ ownerId: user._id }))
        return res.status(409).json({
          error: {
            code: "PUBLISHER_APPLICATION_EXISTS",
            message: "أغلق طلب دار النشر أو انقل ملكيته قبل حذف الحساب.",
          },
        });
      if (!["reader", "author", "publisher_employee"].includes(user.role)) {
        return res.status(403).json({
          error: {
            code: "ACCOUNT_ROLE_RESTRICTED",
            message: "حساب مالك المنصة أو مالك دار النشر يحتاج نقل الملكية أو إجراء إداري قبل إغلاقه.",
          },
        });
      }
      if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
        return res
          .status(401)
          .json({ error: { code: "INVALID_CURRENT_PASSWORD", message: "كلمة المرور الحالية غير صحيحة." } });
      }
      await issuePasswordResetCode(user.id, user.email);
      return res.json({ message: "تم إرسال كود تأكيد حذف الحساب إلى بريدك الإلكتروني. صلاحيته 10 دقائق." });
    } catch (error) {
      if (error instanceof Error && error.message === "PASSWORD_CODE_COOLDOWN")
        return res
          .status(429)
          .json({ error: { code: "PASSWORD_CODE_COOLDOWN", message: "انتظر دقيقة قبل طلب كود جديد." } });
      next(error);
    }
  },
);

passwordRouter.post(
  "/delete-account/confirm",
  passwordLimiter,
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const parsed = deleteAccountConfirmSchema.safeParse(req.body);
      if (!parsed.success)
        return res.status(400).json({
          error: { code: "VALIDATION_ERROR", message: "أدخل كلمة المرور والكود واكتب DELETE للتأكيد." },
        });
      const user = await User.findById(req.auth?.userId).select("+passwordHash");
      if (!user || !user.isActive || !user.emailVerified)
        return res.status(401).json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح." } });
      if (await Publisher.exists({ ownerId: user._id }))
        return res.status(409).json({
          error: {
            code: "PUBLISHER_APPLICATION_EXISTS",
            message: "أغلق طلب دار النشر أو انقل ملكيته قبل حذف الحساب.",
          },
        });
      if (!["reader", "author", "publisher_employee"].includes(user.role)) {
        return res.status(403).json({
          error: {
            code: "ACCOUNT_ROLE_RESTRICTED",
            message: "لا يمكن حذف هذا النوع من الحسابات قبل معالجة ملكية أو إدارة الجهة المرتبطة به.",
          },
        });
      }
      if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
        return res
          .status(401)
          .json({ error: { code: "INVALID_CURRENT_PASSWORD", message: "كلمة المرور الحالية غير صحيحة." } });
      }
      const pendingOrder = await Order.exists({
        buyerId: user._id,
        status: { $nin: ["received", "cancelled"] },
      });
      if (pendingOrder)
        return res.status(409).json({
          error: {
            code: "PENDING_ORDERS",
            message: "لا يمكن إغلاق الحساب قبل اكتمال الطلبات الحالية أو إلغائها.",
          },
        });
      const challenge = await validatePasswordResetCode(user.id, parsed.data.code);
      if (!challenge) return res.status(400).json(invalidCodeResponse);

      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const now = new Date();
          const consumed = await PasswordResetToken.findOneAndUpdate(
            {
              _id: challenge.challengeId,
              userId: user._id,
              codeHash: challenge.codeHash,
              expiresAt: { $gt: now },
              usedAt: null,
              attempts: { $lt: PASSWORD_CODE_MAX_ATTEMPTS },
            },
            { $set: { usedAt: now } },
            { returnDocument: "after", session },
          );
          if (!consumed) throw new Error("DELETE_ACCOUNT_CODE_USED");

          const authoredPosts = await Post.find({ authorId: user._id }).select("_id").session(session);
          const postIds = authoredPosts.map((post) => post._id);
          const commentIds = new Set<string>();
          const initialComments = await Comment.find({
            $or: [{ authorId: user._id }, { postId: { $in: postIds } }],
          })
            .select("_id")
            .session(session);
          for (const comment of initialComments) commentIds.add(String(comment._id));
          let frontier = [...commentIds].map((id) => new mongoose.Types.ObjectId(id));
          while (frontier.length) {
            const children = await Comment.find({ parentId: { $in: frontier } })
              .select("_id")
              .session(session);
            frontier = [];
            for (const child of children) {
              const id = String(child._id);
              if (!commentIds.has(id)) {
                commentIds.add(id);
                frontier.push(child._id);
              }
            }
          }
          if (commentIds.size) await Comment.deleteMany({ _id: { $in: [...commentIds] } }, { session });
          await Post.deleteMany({ authorId: user._id }, { session });
          await Post.updateMany({}, { $pull: { likes: user._id, saves: user._id } }, { session });
          await Follow.deleteMany(
            { $or: [{ followerId: user._id }, { targetUserId: user._id }] },
            { session },
          );
          await ShelfEntry.deleteMany({ userId: user._id }, { session });
          await CartEntry.deleteMany({ userId: user._id }, { session });
          await Notification.deleteMany({ recipientId: user._id }, { session });
          await EmailVerificationToken.deleteMany({ userId: user._id }, { session });
          await EmployeeInvite.deleteMany({ email: user.email }, { session });
          await Book.updateMany({ authorId: user._id }, { $set: { authorId: null } }, { session });
          await Order.updateMany({ buyerId: user._id }, { $set: { buyerNote: "" } }, { session });

          const anonymized = await User.updateOne(
            { _id: user._id, isActive: true, tokenVersion: req.auth!.tokenVersion },
            {
              $set: {
                name: "حساب محذوف",
                email:
                  "deleted-" + user.id + "-" + randomBytes(8).toString("hex") + "@deleted.bookverse.invalid",
                passwordHash: randomBytes(48).toString("hex"),
                isActive: false,
                emailVerified: false,
                publisherPermissions: [],
              },
              $unset: { authorProfile: 1, publisherId: 1 },
              $inc: { tokenVersion: 1 },
            },
            { session },
          );
          if (anonymized.modifiedCount !== 1) throw new Error("DELETE_ACCOUNT_USER_UPDATE_FAILED");
          await PasswordResetToken.deleteMany({ userId: user._id }, { session });
        });
      } finally {
        await session.endSession();
      }
      return res.json({
        message:
          "تم إغلاق الحساب وإزالة بيانات الملف الشخصي والمحتوى المرتبط به. تم الاحتفاظ بسجلات الطلبات بعد إخفاء بيانات الحساب.",
      });
    } catch (error) {
      if (error instanceof Error && error.message === "DELETE_ACCOUNT_CODE_USED")
        return res.status(400).json(invalidCodeResponse);
      next(error);
    }
  },
);

passwordRouter.post(
  "/change-password/confirm",
  passwordLimiter,
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success)
        return res.status(400).json({
          error: {
            code: "VALIDATION_ERROR",
            message: parsed.error.issues[0]?.message ?? "راجع البيانات.",
          },
        });
      if (parsed.data.currentPassword === parsed.data.newPassword) {
        return res
          .status(400)
          .json({ error: { code: "SAME_PASSWORD", message: "اختر كلمة مرور مختلفة عن الحالية." } });
      }

      const user = await User.findById(req.auth?.userId).select("+passwordHash");
      if (!user || !user.isActive || !user.emailVerified)
        return res.status(401).json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح." } });
      if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
        return res
          .status(401)
          .json({ error: { code: "INVALID_CURRENT_PASSWORD", message: "كلمة المرور الحالية غير صحيحة." } });
      }

      const challenge = await validatePasswordResetCode(user.id, parsed.data.code);
      if (!challenge) return res.status(400).json(invalidCodeResponse);

      try {
        await completePasswordChange(
          user.id,
          challenge.challengeId,
          challenge.codeHash,
          parsed.data.newPassword,
        );
      } catch (error) {
        if (error instanceof Error && error.message === "PASSWORD_CHALLENGE_ALREADY_USED")
          return res.status(400).json(invalidCodeResponse);
        throw error;
      }

      return res.json({ message: "تم تغيير كلمة المرور بنجاح. سجّل الدخول من جديد." });
    } catch (error) {
      next(error);
    }
  },
);
