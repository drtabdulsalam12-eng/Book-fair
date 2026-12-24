import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { z } from "zod";
import { User } from "../models/User.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import { requireAuth, type AuthRequest } from "../middleware/requireAuth.js";
import { issuePasswordResetCode, validatePasswordResetCode, PASSWORD_CODE_MAX_ATTEMPTS } from "../services/passwordReset.service.js";

export const passwordRouter = Router();

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "محاولات كثيرة. انتظري قليلًا وجربي مرة أخرى." } },
});
passwordRouter.use(passwordLimiter);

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

async function completePasswordChange(userId: string, challengeId: mongoose.Types.ObjectId, codeHash: string, newPassword: string) {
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
        { new: true, session }
      );
      if (!consumed) throw new Error("PASSWORD_CHALLENGE_ALREADY_USED");

      const updated = await User.updateOne(
        { _id: userId, isActive: true, emailVerified: true },
        { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
        { session }
      );
      if (updated.modifiedCount !== 1) throw new Error("USER_UPDATE_FAILED");

      await PasswordResetToken.deleteMany({ userId }, { session });
    });
  } finally {
    await session.endSession();
  }
}

passwordRouter.post("/forgot-password", async (req, res, next) => {
  try {
    const parsed = emailSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "اكتبي بريدًا إلكترونيًا صحيحًا." } });

    const user = await User.findOne({ email: parsed.data.email.toLowerCase(), isActive: true, emailVerified: true });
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

passwordRouter.post("/reset-password", async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "راجعي البيانات." } });

    const user = await User.findOne({ email: parsed.data.email.toLowerCase(), isActive: true, emailVerified: true });
    if (!user) return res.status(400).json(invalidCodeResponse);

    const challenge = await validatePasswordResetCode(user.id, parsed.data.code);
    if (!challenge) return res.status(400).json(invalidCodeResponse);

    try {
      await completePasswordChange(user.id, challenge.challengeId, challenge.codeHash, parsed.data.newPassword);
    } catch (error) {
      if (error instanceof Error && error.message === "PASSWORD_CHALLENGE_ALREADY_USED") return res.status(400).json(invalidCodeResponse);
      throw error;
    }

    return res.json({ message: "تم تغيير كلمة المرور بنجاح. سجّلي الدخول بكلمة المرور الجديدة." });
  } catch (error) {
    next(error);
  }
});

passwordRouter.post("/change-password/request-code", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const parsed = requestCodeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "أدخلي كلمة المرور الحالية بشكل صحيح." } });

    const user = await User.findById(req.auth?.userId).select("+passwordHash");
    if (!user || !user.isActive || !user.emailVerified) return res.status(401).json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح." } });

    if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
      return res.status(401).json({ error: { code: "INVALID_CURRENT_PASSWORD", message: "كلمة المرور الحالية غير صحيحة." } });
    }

    await issuePasswordResetCode(user.id, user.email);
    return res.json({ message: "تم إرسال كود التحقق إلى بريدك الإلكتروني. صلاحيته دقيقتان." });
  } catch (error) {
    if (error instanceof Error && error.message === "PASSWORD_CODE_COOLDOWN") {
      return res.status(429).json({ error: { code: "PASSWORD_CODE_COOLDOWN", message: "انتظري دقيقة قبل طلب كود جديد." } });
    }
    next(error);
  }
});

passwordRouter.post("/change-password/confirm", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "راجعي البيانات." } });
    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return res.status(400).json({ error: { code: "SAME_PASSWORD", message: "اختاري كلمة مرور مختلفة عن الحالية." } });
    }

    const user = await User.findById(req.auth?.userId).select("+passwordHash");
    if (!user || !user.isActive || !user.emailVerified) return res.status(401).json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح." } });
    if (!(await bcrypt.compare(parsed.data.currentPassword, user.passwordHash))) {
      return res.status(401).json({ error: { code: "INVALID_CURRENT_PASSWORD", message: "كلمة المرور الحالية غير صحيحة." } });
    }

    const challenge = await validatePasswordResetCode(user.id, parsed.data.code);
    if (!challenge) return res.status(400).json(invalidCodeResponse);

    try {
      await completePasswordChange(user.id, challenge.challengeId, challenge.codeHash, parsed.data.newPassword);
    } catch (error) {
      if (error instanceof Error && error.message === "PASSWORD_CHALLENGE_ALREADY_USED") return res.status(400).json(invalidCodeResponse);
      throw error;
    }

    return res.json({ message: "تم تغيير كلمة المرور بنجاح. سجّلي الدخول من جديد." });
  } catch (error) {
    next(error);
  }
});
