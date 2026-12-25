import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { env } from "../config/env.js";

export type AuthRequest = Request & {
  auth?: { userId: string; role: string; tokenVersion: number };
};

type AccessTokenPayload = jwt.JwtPayload & {
  sub: string;
  role: string;
  ver: number;
};

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";

  if (!token) {
    res.status(401).json({
      error: { code: "UNAUTHORIZED", message: "سجّل الدخول للمتابعة." },
    });
    return;
  }

  let payload: AccessTokenPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] }) as AccessTokenPayload;
    if (
      typeof payload.sub !== "string" ||
      typeof payload.role !== "string" ||
      !Number.isInteger(payload.ver)
    ) {
      throw new Error("Invalid access token payload");
    }
  } catch {
    res.status(401).json({
      error: { code: "INVALID_TOKEN", message: "انتهت صلاحية الجلسة. سجّل الدخول مرة تانية." },
    });
    return;
  }

  try {
    const user = await User.findById(payload.sub).select("role tokenVersion isActive emailVerified");
    if (
      !user ||
      !user.isActive ||
      !user.emailVerified ||
      user.role !== payload.role ||
      user.tokenVersion !== payload.ver
    ) {
      res.status(401).json({
        error: { code: "SESSION_REVOKED", message: "انتهت صلاحية الجلسة. سجّل الدخول مرة تانية." },
      });
      return;
    }

    req.auth = {
      userId: user.id,
      role: user.role,
      tokenVersion: user.tokenVersion,
    };
    next();
  } catch (error) {
    next(error);
  }
}
