
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import PasswordResetToken from "../models/PasswordResetToken.js";
import { env } from "../config/env.js";
import { sendPasswordCodeEmail } from "./email.service.js";

const CODE_LIFETIME_MS = 2 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashCode(code: string): string {
  return createHmac("sha256", env.JWT_SECRET)
    .update(code)
    .digest("hex");
}

function generateCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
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

export async function verifyAndConsumePasswordResetCode(
  userId: string,
  code: string
): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) {
    return false;
  }

  const now = new Date();

  const token = await PasswordResetToken.findOne({
    userId,
    expiresAt: { $gt: now },
    usedAt: null,
    attempts: { $lt: MAX_ATTEMPTS },
  }).select("+codeHash");

  if (!token) {
    return false;
  }

  const submittedHash = Buffer.from(hashCode(code), "hex");
  const storedHash = Buffer.from(token.codeHash, "hex");

  if (
    submittedHash.length !== storedHash.length ||
    !timingSafeEqual(submittedHash, storedHash)
  ) {
    await PasswordResetToken.updateOne(
      {
        _id: token._id,
        attempts: token.attempts,
        usedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $inc: { attempts: 1 },
      }
    );

    return false;
  }

  const consumed = await PasswordResetToken.findOneAndUpdate(
    {
      _id: token._id,
      attempts: token.attempts,
      usedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: { usedAt: now },
    },
    {
      new: true,
    }
  );

  return Boolean(consumed);
}
