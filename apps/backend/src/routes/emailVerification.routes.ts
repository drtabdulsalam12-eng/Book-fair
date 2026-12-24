
import { Router, type Request, type Response } from "express";
import type { Model } from "mongoose";
import { randomBytes, createHash } from "crypto";

import { EmailVerificationToken } from "../models/EmailVerificationToken";
import { sendVerificationEmail } from "../services/email.service";

type UserDocument = {
  _id: unknown;
  email: string;
  emailVerified: boolean;
};

export function createEmailVerificationRouter(
  UserModel: Model<UserDocument>
) {
  const router = Router();

  // إرسال رسالة التحقق
  router.post(
    "/send-verification",
    async (req: Request, res: Response) => {
      try {
        const email =
          typeof req.body?.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        if (!email) {
          return res.status(400).json({
            error: { message: "البريد الإلكتروني مطلوب." },
          });
        }

        const user = await UserModel.findOne({ email });

        // لا نكشف هل البريد مسجل أم لا
        if (!user || user.emailVerified) {
          return res.status(200).json({
            message:
              "إذا كان الحساب موجودًا ويحتاج إلى التحقق، ستصلك رسالة.",
          });
        }

        const rawToken = randomBytes(32).toString("hex");

        const tokenHash = createHash("sha256")
          .update(rawToken)
          .digest("hex");

        await EmailVerificationToken.findOneAndDelete({
          userId: user._id,
        });

        await EmailVerificationToken.create({
          userId: user._id,
          tokenHash,
          expiresAt: new Date(Date.now() + 30 * 60 * 1000),
        });

        try {
          await sendVerificationEmail(email, rawToken);
        } catch {
          await EmailVerificationToken.findOneAndDelete({
            userId: user._id,
          });

          return res.status(503).json({
            error: {
              message:
                "تعذر إرسال رسالة التحقق حاليًا. حاولي لاحقًا.",
            },
          });
        }

        return res.status(200).json({
          message: "تم إرسال رسالة التحقق إلى بريدك الإلكتروني.",
        });
      } catch {
        return res.status(500).json({
          error: { message: "حدث خطأ أثناء إرسال رسالة التحقق." },
        });
      }
    }
  );

  // تأكيد البريد باستخدام الرمز
  router.post(
    "/verify-email",
    async (req: Request, res: Response) => {
      try {
        const token =
          typeof req.body?.token === "string"
            ? req.body.token.trim()
            : "";

        if (!token) {
          return res.status(400).json({
            error: { message: "رمز التحقق غير موجود." },
          });
        }

        const tokenHash = createHash("sha256")
          .update(token)
          .digest("hex");

        const verification =
          await EmailVerificationToken.findOne({
            tokenHash,
            expiresAt: { $gt: new Date() },
          });

        if (!verification) {
          return res.status(400).json({
            error: {
              message: "الرابط غير صالح أو انتهت صلاحيته.",
            },
          });
        }

        const user = await UserModel.findByIdAndUpdate(
          verification.userId,
          { $set: { emailVerified: true } },
          { new: true }
        );

        if (!user) {
          await EmailVerificationToken.deleteOne({
            _id: verification._id,
          });

          return res.status(404).json({
            error: { message: "الحساب غير موجود." },
          });
        }

        // الرمز يستخدم مرة واحدة فقط
        await EmailVerificationToken.deleteOne({
          _id: verification._id,
        });

        return res.status(200).json({
          message: "تم تأكيد بريدك الإلكتروني بنجاح.",
        });
      } catch {
        return res.status(500).json({
          error: { message: "تعذر تأكيد البريد الإلكتروني." },
        });
      }
    }
  );

  return router;
}

