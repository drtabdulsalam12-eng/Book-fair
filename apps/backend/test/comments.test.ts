import assert from "node:assert/strict";
import { test } from "node:test";
import { createUser } from "../src/core/auth.js";
import type { Ctx, Deps } from "../src/core/http.js";
import { handle } from "../src/core/index.js";
import { seed } from "../src/core/seed.js";
import { MemoryStore } from "../src/core/store.js";

test("only the writer edits or deletes a comment", async () => {
  const d: Deps = { store: new MemoryStore(), hashRounds: 10, now: Date.now, sendEmail: async () => true };
  await createUser(d as Ctx, { name: "Admin", email: "a@t.eg", role: "admin", verified: true }, "password-1234");
  await seed(d, "sample-password-1");
  const signIn = async (email: string) => {
    await createUser(d as Ctx, { name: "Test", email, role: "reader", verified: true }, "password-1234");
    const r = await handle(d, { method: "POST", path: "/auth/login", body: { login: email, password: "password-1234" } });
    return (r.body as { token: string }).token;
  };
  const writer = await signIn("w@t.eg");
  const other = await signIn("o@t.eg");
  const [post] = await d.store.find<{ id: string }>("posts");
  await handle(d, { method: "POST", path: `/posts/${post.id}/comments`, body: { text: "one" }, token: writer });
  const [comment] = (await d.store.find<{ id: string; text: string }>("comments")).filter((c) => c.text === "one");
  const path = `/comments/${comment.id}`;
  assert.equal((await handle(d, { method: "DELETE", path, token: other })).status, 403);
  assert.equal((await handle(d, { method: "PATCH", path, body: { text: "two" }, token: writer })).status, 200);
  assert.equal((await handle(d, { method: "DELETE", path, token: writer })).status, 200);
  assert.equal((await handle(d, { method: "DELETE", path, token: writer })).status, 404);
});
