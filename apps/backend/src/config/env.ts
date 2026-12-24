import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:5173"),
  APP_URL: z.string().url().default("http://localhost:5173"),
  MONGODB_URI: z.string().optional().default(""),
  JWT_SECRET: z.string().min(32).default("development-only-change-this-secret-32chars"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  RESEND_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().optional().default(""),
});

export const env = envSchema.parse(process.env);
