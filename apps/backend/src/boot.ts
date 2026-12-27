import mongoose from "mongoose";
import { createApp } from "./app.js";
import { createUser } from "./core/auth.js";
import type { Ctx, Deps } from "./core/http.js";
import { seed } from "./core/seed.js";
import { env } from "./env.js";
import { mongoStore } from "./mongoStore.js";
import { sendEmail } from "./services.js";

/** Connects the database and builds the API, for a long-running server or a serverless function. */
export async function boot() {
  if (!env.MONGODB_URI) throw new Error("MONGODB_URI is missing. See apps/backend/.env.example.");
  await mongoose.connect(env.MONGODB_URI);
  const deps: Deps = { store: mongoStore, sendEmail, hashRounds: 600_000, now: Date.now };

  // The first administrator comes from the environment, never from public sign-up.
  const email = env.ADMIN_EMAIL.trim().toLowerCase();
  if (email && env.ADMIN_PASSWORD.length >= 12 && !(await mongoStore.get("emails", email)))
    await createUser(deps as Ctx, { name: "Admin", email, role: "admin", verified: true }, env.ADMIN_PASSWORD);

  // Fills an empty database once with sample data. The marker stops a second instance from repeating it.
  if (env.SEED_PASSWORD.length >= 12 && !(await mongoStore.find("publishers")).length) {
    if ((await mongoStore.find("users", { role: "admin" })).length && (await mongoStore.insert("claims", { id: "seed" })))
      await seed(deps, env.SEED_PASSWORD);
  }

  return createApp(deps, { origin: env.FRONTEND_ORIGIN, trustProxy: env.TRUST_PROXY, httpsOnly: env.NODE_ENV === "production" });
}
