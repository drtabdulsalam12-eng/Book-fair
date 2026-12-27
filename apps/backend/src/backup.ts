// npm run backup                     writes every collection to backups/<date>.json
// npm run backup -- restore <file>   puts them back (existing documents with the same id are replaced)
import { mkdir, readFile, writeFile } from "node:fs/promises";
import mongoose from "mongoose";
import { env } from "./env.js";

if (!env.MONGODB_URI) throw new Error("MONGODB_URI is missing.");
await mongoose.connect(env.MONGODB_URI);
const db = mongoose.connection.db!;
const [command, file] = process.argv.slice(2);

if (command === "restore") {
  if (!file) throw new Error("Give the backup file to restore.");
  const data = JSON.parse(await readFile(file, "utf8")) as Record<string, { _id: string }[]>;
  for (const [name, rows] of Object.entries(data))
    for (const row of rows)
      await db.collection<{ _id: string }>(name).replaceOne({ _id: row._id }, row, { upsert: true });
  console.log(`Restored ${file}`);
} else {
  const data: Record<string, unknown[]> = {};
  // Sessions, one-time codes and counters are short-lived and left out.
  for (const { name } of await db.listCollections().toArray())
    if (!["sessions", "codes", "locks", "throttles"].includes(name)) data[name] = await db.collection(name).find().toArray();
  await mkdir("backups", { recursive: true });
  const path = `backups/${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  // The file holds personal data: readable by this user only, and never committed.
  await writeFile(path, JSON.stringify(data), { mode: 0o600 });
  console.log(`Saved ${path}`);
}
await mongoose.disconnect();
