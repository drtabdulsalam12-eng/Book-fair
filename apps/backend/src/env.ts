import "dotenv/config";
import { z } from "zod";

export const env = z
  .object({
    PORT: z.coerce.number().int().positive().default(4000),
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    FRONTEND_ORIGIN: z.string().url().default("http://localhost:5173"),
    MONGODB_URI: z.string().default(""),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    RESEND_API_KEY: z.string().default(""),
    EMAIL_FROM: z.string().default(""),
    ANTHROPIC_API_KEY: z.string().default(""),
    AI_MODEL: z.string().default("claude-haiku-5-5"),
    ADMIN_EMAIL: z.string().default(""),
    ADMIN_PASSWORD: z.string().default(""),
  })
  .parse(process.env);
