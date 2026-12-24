
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";
import PasswordResetToken from "../models/PasswordResetToken.js";
import { env } from "../config/env.js";
import { sendPasswordCodeEmail } from "./email.service.js";

const CODE_LIFETIME_MS = 2 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

export const PASSWORD_CODE_MAX_ATTEMPTS = 5;

function hashCode(code: string): string {
  return createHmac("sha256", env.JWT_SECRET)
    .update(code)
    .digest("hex");
}

function generateCode(): string {
  return randomInt(0, 1_000_000)
    .toString()
    .padStart(6, "0");
}

export async function issuePasswordResetCode(
  userId: string,
  email: string
): Promise<void> {
  const now = new Date();

  const recentToken = await PasswordResetToken.findOne({
    userId,
    createdAt: {
      $gt: new Date(now.getTime() - RESEND_COOLDOWN_MS),
    },
    usedAt: null,
  }).select("_id");

  if (recentToken) {
    throw new Error("PASSWORD_CODE_COOLDOWN");
  }

  await PasswordResetToken.deleteMany({ userId });

  const code = generateCode();

  const token = await PasswordResetToken.create({
    userId,
    codeHash: hashCode(code),
    expiresAt: new Date(now.getTime() + CODE_LIFETIME_MS),
    attempts: 0,
    usedAt: null,
  });

  try {
    await sendPasswordCodeEmail(email, code);
  } catch (error) {
    await PasswordResetToken.deleteOne({
      _id: token._id,
      usedAt: null,
    });

    throw error;
  }
}

export async function validatePasswordResetCode(
  userId: string,
  code: string
): Promise<{
  challengeId: mongoose.Types.ObjectId;
  codeHash: string;
} | null> {
  if (!/^\d{6}$/.test(code)) {
    return null;
  }

  const now = new Date();

  const token = await PasswordResetToken.findOne({
    userId,
    expiresAt: { $gt: now },
    usedAt: null,
    attempts: { $lt: PASSWORD_CODE_MAX_ATTEMPTS },
  }).select("+codeHash");

  if (!token) {
    return null;
  }

  const submittedHash = Buffer.from(hashCode(code), "hex");
  const storedHash = Buffer.from(token.codeHash, "hex");

  const isValid =
    submittedHash.length === storedHash.length &&
    timingSafeEqual(submittedHash, storedHash);

  if (!isValid) {
    await PasswordResetToken.updateOne(
      {
        _id: token._id,
        usedAt: null,
        expiresAt: { $gt: new Date() },
        attempts: { $lt: PASSWORD_CODE_MAX_ATTEMPTS },
      },
      {
        $inc: { attempts: 1 },
      }
    );

    return null;
  }

  return {
    challengeId: token._id,
    codeHash: token.codeHash,
  };
}
