import mongoose from "mongoose";
import { createApp } from "./app.js";
import { createUser } from "./core/auth.js";
import type { Ctx, Deps } from "./core/http.js";
import { env } from "./env.js";
import { mongoStore } from "./mongoStore.js";
import { sendEmail } from "./services.js";

async function start() {
  if (!env.MONGODB_URI) throw new Error("MONGODB_URI is missing. See apps/backend/.env.example.");
  await mongoose.connect(env.MONGODB_URI);
  const deps: Deps = { store: mongoStore, sendEmail, hashRounds: 600_000, now: Date.now };

  // The first administrator comes from the environment, never from public sign-up.
  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  if (email && env.ADMIN_PASSWORD.length >= 12 && !(await mongoStore.get("emails", email)))
    await createUser(deps as Ctx, { name: "Admin", email, role: "admin", verified: true }, env.ADMIN_PASSWORD);

  createApp(deps, { origin: env.FRONTEND_ORIGIN, trustProxy: env.TRUST_PROXY, httpsOnly: env.NODE_ENV === "production" }).listen(env.PORT, () =>
    console.log(`BOOKVERSE API on http://localhost:${env.PORT}`),
  );
}

start().catch((error) => {
  console.error("Failed to start BOOKVERSE:", error);
  process.exit(1);
});
