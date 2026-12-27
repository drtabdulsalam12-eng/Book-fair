import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../src/core/auth.js";
import type { Ctx, Deps } from "../src/core/http.js";
import { seed } from "../src/core/seed.js";
import { MemoryStore } from "../src/core/store.js";

test("sample data fills an empty database", async () => {
  const d: Deps = { store: new MemoryStore(), hashRounds: 10, now: Date.now, sendEmail: async () => true };
  await createUser(d as Ctx, { name: "Admin", email: "a@t.eg", role: "admin", verified: true }, "password-1234");
  await seed(d, "sample-password-1");
  assert.equal((await d.store.find("publishers")).length, 3);
  assert.equal((await d.store.find("books")).length, 10);
  assert.equal((await d.store.find("posts")).length, 2);
});
