import { createHash, randomBytes } from "node:crypto";
import { EmailVerificationToken } from "../models/EmailVerificationToken.js";
import { sendVerificationEmail } from "./email.service.js";

const TOKEN_LIFETIME_MS = 30 * 60 * 1000;

export async function issueEmailVerification(userId: string, email: string): Promise<void> {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashVerificationToken(rawToken);

  await EmailVerificationToken.findOneAndDelete({ userId });
  const tokenDocument = await EmailVerificationToken.create({
    userId,
    tokenHash,
    expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
  });

  try {
    await sendVerificationEmail(email, rawToken);
  } catch (error) {
    await EmailVerificationToken.deleteOne({ _id: tokenDocument._id });
    throw error;
  }
}

export function hashVerificationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
