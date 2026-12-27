import cors from "cors";
import express from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { handle, type Deps } from "./core/index.js";

export function createApp(deps: Deps, options: { origin: string; trustProxy?: number; httpsOnly?: boolean }) {
  const app = express();
  if (options.trustProxy) app.set("trust proxy", options.trustProxy);
  app.use(helmet({ frameguard: { action: "deny" }, referrerPolicy: { policy: "no-referrer" } }));
  if (options.httpsOnly)
    app.use((req, res, next) =>
      req.secure ? next() : void res.status(403).json({ ar: "استخدم HTTPS.", en: "Use HTTPS." }),
    );
  app.use(cors({ origin: options.origin }));

  const limit = (max: number) =>
    rateLimit({ windowMs: 15 * 60_000, limit: max, standardHeaders: "draft-7", legacyHeaders: false });
  app.use("/api/v1/auth", limit(150));
  app.use("/api/v1/invites", limit(30));
  app.use("/api/v1/assistant", limit(60));
  app.use("/api", limit(1500));

  // Larger bodies only where files or spreadsheets are expected.
  app.use("/api/v1/files", express.json({ limit: "4300kb" }));
  app.use("/api/v1/house/import", express.json({ limit: "3mb" }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/api/v1/health", (_req, res) => void res.json({ status: "ok" }));
  app.use("/api/v1", async (req, res) => {
    const result = await handle(deps, {
      method: req.method,
      path: req.path,
      query: Object.fromEntries(Object.entries(req.query).map(([k, v]) => [k, String(v)])),
      body: req.body,
      token: req.headers.authorization?.replace(/^Bearer /, ""),
      ip: req.ip,
    });
    res.status(result.status).json(result.body);
  });
  app.use((error: { status?: number }, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(error.status ?? 500).json({ ar: "تعذر قراءة الطلب.", en: "The request could not be read." });
  });
  return app;
}
