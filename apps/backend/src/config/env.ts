import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:5173"),
  APP_URL: z.string().url().default("http://localhost:5173"),
  MONGODB_URI: z.string().optional().default(""),
  JWT_SECRET: z.string().min(32).default("development-only-change-this-secret-32chars"),
  JWT_EXPIRES_IN: z.string().default("30m"),
  RESEND_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().optional().default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
});

export const env = envSchema.parse(process.env);

if (env.NODE_ENV === "production" && env.JWT_SECRET === "development-only-change-this-secret-32chars") {
  throw new Error("JWT_SECRET must be replaced with a strong production secret.");
}
