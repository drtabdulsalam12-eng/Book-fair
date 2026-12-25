
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.js";
import { emailVerificationRouter } from "./routes/emailVerification.routes.js";
import { passwordRouter } from "./routes/password.routes.js";
import { workspaceRouter } from "./routes/workspace.routes.js";

export const app = express();

app.use(helmet());
app.use(cors({ origin: env.FRONTEND_ORIGIN }));
app.use(express.json({ limit: "12mb" }));

// Authentication
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/auth", emailVerificationRouter);

// Publisher, community, shelf and order workspace
app.use("/api/v1", workspaceRouter);

// Password reset and change
app.use("/api/v1/auth", passwordRouter);

// Health check
app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "bookverse-api",
    timestamp: new Date().toISOString(),
  });
});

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
app.use(
  (
    error: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(error);

    res.status(500).json({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "حصل خطأ داخلي. حاولي مرة تانية.",
      },
    });
  }
);
