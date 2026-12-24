
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { EmailVerificationToken } from "../models/EmailVerificationToken.js";
import { User } from "../models/User.js";
import {
  issueEmailVerification,
  hashVerificationToken,
} from "../services/emailVerification.service.js";

export const emailVerificationRouter = Router();

const resendLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 3,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: {
      code: "RATE_LIMITED",
      message: "طلبات كثيرة. انتظري قليلًا قبل المحاولة مرة أخرى.",
    },
  },
});

emailVerificationRouter.post(
  "/send-verification",
  resendLimiter,
  async (req, res, next) => {
    try {
      const email =
        typeof req.body?.email === "string"
          ? req.body.email.trim().toLowerCase()
          : "";

      if (!email) {
        return res.status(400).json({
          error: {
            code: "VALIDATION_ERROR",
            message: "البريد الإلكتروني مطلوب.",
          },
        });
      }

      const user = await User.findOne({ email });

      if (!user || user.emailVerified) {
        return res.json({
          message:
            "إذا كان الحساب موجودًا ويحتاج إلى التحقق، ستصلك رسالة.",
        });
      }

      await issueEmailVerification(user.id, user.email);

      return res.json({
        message: "تم إرسال رابط تحقق جديد. صلاحيته دقيقتان.",
      });
    } catch (error) {
      console.error("[SEND VERIFICATION ERROR]", error);

      if (process.env.NODE_ENV === "development") {
        return res.status(500).json({
          error: {
            code: "VERIFICATION_FAILED",
            message:
              error instanceof Error ? error.message : "Unknown error",
          },
        });
      }

      return next(error);
    }
  }
);

emailVerificationRouter.post("/verify-email", async (req, res, next) => {
  try {
    const token =
      typeof req.body?.token === "string" ? req.body.token.trim() : "";

    if (!token || token.length !== 64) {
      return res.status(400).json({
        error: {
          code: "INVALID_TOKEN",
          message: "رابط التحقق غير صالح أو انتهت صلاحيته.",
        },
      });
    }

    const tokenHash = hashVerificationToken(token);

    const verification = await EmailVerificationToken.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    });

    if (!verification) {
      return res.status(400).json({
        error: {
          code: "INVALID_TOKEN",
          message:
            "رابط التحقق غير صالح أو انتهت صلاحيته. اطلبي رابطًا جديدًا.",
        },
      });
    }

    const user = await User.findByIdAndUpdate(
      verification.userId,
      { $set: { emailVerified: true } },
      { new: true }
    );

    await EmailVerificationToken.deleteOne({ _id: verification._id });

    if (!user) {
      return res.status(404).json({
        error: {
          code: "USER_NOT_FOUND",
          message: "الحساب غير موجود.",
        },
      });
    }

    return res.json({
      message: "تم تأكيد بريدك الإلكتروني بنجاح. يمكنك تسجيل الدخول الآن.",
    });
  } catch (error) {
    console.error("[VERIFY EMAIL ERROR]", error);
    return next(error);
  }
});
