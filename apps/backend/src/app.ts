import express from "express";
import cors from "cors";
import helmet from "helmet";

import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.js";
import { emailVerificationRouter } from "./routes/emailVerification.routes.js";
import { passwordRouter } from "./routes/password.routes.js";
import { workspaceRouter } from "./routes/workspace.routes.js";

export const app = express();

// Behind a hosting proxy the rate limiter needs the real client IP.
if (env.TRUST_PROXY) app.set("trust proxy", env.TRUST_PROXY);

app.use(helmet());
app.use(cors({ origin: env.FRONTEND_ORIGIN }));
// Only the Excel import needs a large body; it is parsed after authentication in its own route.
const smallJson = express.json({ limit: "100kb" });
app.use((req, res, next) =>
  req.path === "/api/v1/publishers/books/import" ? next() : smallJson(req, res, next),
);

// Authentication
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/auth", emailVerificationRouter);

// Health check
app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "bookverse-api",
    timestamp: new Date().toISOString(),
  });
});

// Password routes must be mounted before the workspace router, which requires a session for everything.
app.use("/api/v1/auth", passwordRouter);

// Publisher, community, shelf and order workspace
app.use("/api/v1", workspaceRouter);

// Not found
app.use((_req, res) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "المسار المطلوب غير موجود.",
    },
  });
});

// Global error handler
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = (error as { status?: number })?.status;
  if (status === 400 || status === 413) {
    return res
      .status(status)
      .json({ error: { code: "BAD_REQUEST", message: "تعذر قراءة الطلب أو أن حجمه أكبر من المسموح." } });
  }
  if ((error as { name?: string })?.name === "CastError") {
    return res.status(400).json({ error: { code: "INVALID_ID", message: "المعرّف غير صالح." } });
  }
  console.error(error);

  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "حصل خطأ داخلي. حاول مرة تانية.",
    },
  });
});
