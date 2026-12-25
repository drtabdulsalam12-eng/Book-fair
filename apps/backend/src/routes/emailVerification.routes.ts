import { Router } from "express";
import rateLimit from "express-rate-limit";
import { EmailVerificationToken } from "../models/EmailVerificationToken.js";
import { User } from "../models/User.js";
import { issueEmailVerification, hashVerificationToken } from "../services/emailVerification.service.js";

export const emailVerificationRouter = Router();

const resendLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "طلبات كثيرة. انتظر قليلًا قبل المحاولة مرة أخرى." } },
});

emailVerificationRouter.post("/send-verification", resendLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res
        .status(400)
        .json({ error: { code: "VALIDATION_ERROR", message: "اكتب بريدًا إلكترونيًا صحيحًا." } });
    }

    const user = await User.findOne({ email, isActive: true });
    if (!user || user.emailVerified) {
      return res.json({ message: "إذا كان الحساب موجودًا ويحتاج إلى التحقق، ستصلك رسالة." });
    }

    try {
      await issueEmailVerification(user.id, user.email);
    } catch (error) {
      // Same answer either way, so the response does not reveal whether the account exists.
      console.error("Could not send verification email:", error);
    }
    return res.json({ message: "إذا كان الحساب موجودًا ويحتاج إلى التحقق، ستصلك رسالة." });
  } catch (error) {
    console.error("Could not send verification email:", error);
    next(error);
  }
});

emailVerificationRouter.post("/verify-email", async (req, res, next) => {
  try {
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return res
        .status(400)
        .json({ error: { code: "INVALID_TOKEN", message: "رابط التحقق غير صالح أو انتهت صلاحيته." } });
    }

    // Atomic delete makes the verification link single-use, including concurrent requests.
    const verification = await EmailVerificationToken.findOneAndDelete({
      tokenHash: hashVerificationToken(token),
      expiresAt: { $gt: new Date() },
    });

    if (!verification) {
      return res.status(400).json({
        error: {
          code: "INVALID_TOKEN",
          message: "رابط التحقق غير صالح أو انتهت صلاحيته. اطلبي رابطًا جديدًا.",
        },
      });
    }

    const user = await User.findOneAndUpdate(
      { _id: verification.userId, isActive: true, emailVerified: false },
      { $set: { emailVerified: true } },
      { returnDocument: "after" },
    );

    if (!user) {
      return res
        .status(400)
        .json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح أو تم تأكيد البريد بالفعل." } });
    }

    return res.json({ message: "تم تأكيد بريدك الإلكتروني بنجاح. يمكنك تسجيل الدخول الآن." });
  } catch (error) {
    next(error);
  }
});
