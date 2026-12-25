import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../models/User.js";
import { env } from "../config/env.js";
import { requireAuth, type AuthRequest } from "../middleware/requireAuth.js";
import { issueEmailVerification } from "../services/emailVerification.service.js";

export const authRouter = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "محاولات كثيرة. انتظر قليلًا وجرّب مرة أخرى." } },
});

// Compared against when the email is unknown, so both failures take about the same time.
const DUMMY_HASH = bcrypt.hashSync("no-such-account", 12);

const authorProfileSchema = z
  .object({
    penName: z.string().trim().max(80).optional().default(""),
    bio: z.string().trim().max(500).optional().default(""),
    genres: z.array(z.string().trim().min(1).max(40)).max(12).optional().default([]),
  })
  .optional();
const registerSchema = z.object({
  name: z.string().trim().min(2, "الاسم لازم يكون حرفين على الأقل.").max(80),
  email: z.string().trim().email("اكتب بريدًا إلكترونيًا صحيحًا.").max(254),
  password: z.string().min(8, "كلمة المرور لازم تكون 8 أحرف على الأقل.").max(72),
  role: z.enum(["reader", "author"]).default("reader"),
  authorProfile: authorProfileSchema,
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(72),
});

function createAccessToken(user: { id: string; role: string; tokenVersion: number }) {
  return jwt.sign({ role: user.role, ver: user.tokenVersion }, env.JWT_SECRET, {
    subject: user.id,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}
function publicUser(user: {
  id: string;
  name: string;
  email: string;
  role: string;
  emailVerified: boolean;
  authorProfile?: { penName?: string; bio?: string; genres?: string[] } | null;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
    ...(user.role === "author"
      ? { authorProfile: user.authorProfile ?? { penName: "", bio: "", genres: [] } }
      : {}),
  };
}

authRouter.post("/register", authLimiter, async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "راجع البيانات." },
      });
    const email = parsed.data.email.toLowerCase();
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    let user;
    try {
      user = await User.create({
        name: parsed.data.name,
        email,
        passwordHash,
        role: parsed.data.role,
        ...(parsed.data.role === "author" ? { authorProfile: parsed.data.authorProfile ?? {} } : {}),
        emailVerified: false,
        isActive: true,
        tokenVersion: 0,
      });
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
        return res.status(409).json({
          error: {
            code: "EMAIL_EXISTS",
            message: "البريد الإلكتروني مسجل بالفعل. جرّب تسجيل الدخول أو إعادة إرسال رابط التحقق.",
          },
        });
      }
      throw error;
    }
    let emailSent = true;
    try {
      await issueEmailVerification(user.id, user.email);
    } catch (error) {
      emailSent = false;
      console.error("Could not send initial verification email:", error);
    }
    return res.status(201).json({
      data: {
        user: publicUser({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          emailVerified: user.emailVerified,
          authorProfile: user.authorProfile,
        }),
        verificationRequired: true,
        emailSent,
      },
      message: emailSent
        ? "تم إنشاء الحساب. راجع بريدك لتأكيده قبل تسجيل الدخول."
        : "تم إنشاء الحساب، لكن تعذر إرسال رسالة التحقق. يمكنك طلب إرسالها مرة أخرى.",
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/login", authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .json({ error: { code: "VALIDATION_ERROR", message: "راجع البريد الإلكتروني وكلمة المرور." } });
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select("+passwordHash");
    const passwordOk = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.isActive || !passwordOk) {
      return res.status(401).json({
        error: { code: "INVALID_CREDENTIALS", message: "البريد الإلكتروني أو كلمة المرور غير صحيحة." },
      });
    }
    if (!user.emailVerified)
      return res.status(403).json({
        error: { code: "EMAIL_NOT_VERIFIED", message: "لازم تأكد بريدك الإلكتروني قبل تسجيل الدخول." },
      });
    const token = createAccessToken({ id: user.id, role: user.role, tokenVersion: user.tokenVersion });
    return res.json({
      data: {
        user: publicUser({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          emailVerified: user.emailVerified,
          authorProfile: user.authorProfile,
        }),
        accessToken: token,
        expiresIn: env.JWT_EXPIRES_IN,
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = await User.findById(req.auth?.userId);
    if (!user || !user.isActive || !user.emailVerified)
      return res
        .status(401)
        .json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح أو البريد غير مؤكد." } });
    return res.json({
      data: {
        user: publicUser({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          emailVerified: user.emailVerified,
          authorProfile: user.authorProfile,
        }),
      },
    });
  } catch (error) {
    next(error);
  }
});
