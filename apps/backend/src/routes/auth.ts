import { Router } from "express";
import rateLimit from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../models/User.js";
import { env } from "../config/env.js";
import { requireAuth, type AuthRequest } from "../middleware/requireAuth.js";

export const authRouter = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false, message: { error: { code: "RATE_LIMITED", message: "محاولات كتير. استني شوية وجربي تاني." } } });
authRouter.use(authLimiter);

const registerSchema = z.object({
  name: z.string().trim().min(2, "الاسم لازم يكون حرفين على الأقل.").max(80),
  email: z.string().trim().email("اكتبي بريد إلكتروني صحيح.").max(254),
  password: z.string().min(8, "كلمة المرور لازم تكون 8 أحرف على الأقل.").max(72)
});
const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1).max(72) });

function createAccessToken(user: { id: string; role: string }) {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, { subject: user.id, expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"] });
}
function publicUser(user: { id: string; name: string; email: string; role: string; emailVerified: boolean }) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified };
}

authRouter.post("/register", async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "راجعي البيانات." } });
    const email = parsed.data.email.toLowerCase();
    const existing = await User.findOne({ email }).lean();
    if (existing) return res.status(409).json({ error: { code: "EMAIL_EXISTS", message: "البريد الإلكتروني مسجل بالفعل." } });
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await User.create({ name: parsed.data.name, email, passwordHash, role: "reader", emailVerified: false });
    const token = createAccessToken({ id: user.id, role: user.role });
    return res.status(201).json({ data: { user: publicUser({ id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified }), accessToken: token } });
  } catch (error) { next(error); }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: { code: "VALIDATION_ERROR", message: "راجعي البريد الإلكتروني وكلمة المرور." } });
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select("+passwordHash");
    if (!user || !user.isActive || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ error: { code: "INVALID_CREDENTIALS", message: "البريد الإلكتروني أو كلمة المرور غير صحيحة." } });
    }
    const token = createAccessToken({ id: user.id, role: user.role });
    return res.json({ data: { user: publicUser({ id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified }), accessToken: token } });
  } catch (error) { next(error); }
});

authRouter.get("/me", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = await User.findById(req.auth?.userId);
    if (!user || !user.isActive) return res.status(401).json({ error: { code: "USER_UNAVAILABLE", message: "الحساب غير متاح." } });
    return res.json({ data: { user: publicUser({ id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified }) } });
  } catch (error) { next(error); }
});
