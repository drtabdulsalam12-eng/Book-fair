import mongoose from "mongoose";
import { app } from "./app.js";
import { env } from "./config/env.js";

async function start() {
  if (!env.MONGODB_URI) {
    console.error("MONGODB_URI is missing. Add it to apps/backend/.env before starting BOOKVERSE.");
    process.exit(1);
  }
  await mongoose.connect(env.MONGODB_URI);
  console.log("BOOKVERSE database connected");
  app.listen(env.PORT, () => console.log(`BOOKVERSE API running at http://localhost:${env.PORT}`));
}

start().catch((error) => {
  console.error("Failed to start BOOKVERSE:", error);
  process.exit(1);
});
