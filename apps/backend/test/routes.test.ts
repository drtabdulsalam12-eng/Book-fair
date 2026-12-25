// Request handling that must work without a database: mounting order, auth guard, body limits.
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

process.env.JWT_SECRET = "test-secret-that-is-long-enough-0123456789";
const { app } = await import("../src/app.js");

let base = "";
let server: ReturnType<typeof app.listen>;
before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
});
after(() => server.close());

const post = (path: string, body: string) =>
  fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body });

test("health is public", async () => {
  assert.equal((await fetch(`${base}/health`)).status, 200);
});

test("password recovery does not require a session", async () => {
  for (const path of ["/auth/forgot-password", "/auth/reset-password"]) {
    assert.equal((await post(path, "{}")).status, 400, path);
  }
});

test("workspace and account routes require a session", async () => {
  assert.equal((await fetch(`${base}/books`)).status, 401);
  assert.equal((await post("/auth/delete-account/request-code", "{}")).status, 401);
});

test("forged tokens are rejected", async () => {
  const response = await fetch(`${base}/books`, { headers: { Authorization: "Bearer not.a.token" } });
  assert.equal(response.status, 401);
});

test("bad and oversized bodies are client errors", async () => {
  assert.equal((await post("/auth/login", "{")).status, 400);
  assert.equal((await post("/auth/login", JSON.stringify({ x: "a".repeat(200_000) }))).status, 413);
});
