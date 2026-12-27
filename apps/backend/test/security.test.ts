import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import { sheet, world } from "./world.js";

test("two-step sign-in: the password alone does not open a publisher account", async () => {
  const w = world();
  await w.publisher();
  const first = await w.call("POST", "/auth/login", { login: "house@t.eg", password: "password-1234" });
  assert.equal(first.token, undefined);
  assert.equal(first.twoStep, "house@t.eg");
  const sent = w.code("house@t.eg");
  await w.call("POST", "/auth/two-step", { email: "house@t.eg", code: sent === "000000" ? "111111" : "000000" }, undefined, 400);
  const second = await w.call("POST", "/auth/two-step", { email: "house@t.eg", code: sent });
  assert.ok(second.token);
  await w.call("POST", "/auth/two-step", { email: "house@t.eg", code: sent }, undefined, 400);
});

test("codes are limited per address", async () => {
  const w = world();
  await w.account("r@t.eg");
  for (let i = 0; i < 7; i++) await w.call("POST", "/auth/forgot", { email: "r@t.eg" });
  await w.call("POST", "/auth/forgot", { email: "r@t.eg" }, undefined, 429);
  w.tick(3600_001);
  await w.call("POST", "/auth/forgot", { email: "r@t.eg" });
});

test("nobody reaches another account's data by changing an id", async () => {
  const w = world();
  const { owner } = await w.publisher();
  await w.call("POST", "/house/import", { rows: sheet, commit: true }, owner);
  const [book] = await w.call("GET", "/books");
  const a = await w.account("a@t.eg");
  const b = await w.account("b@t.eg");
  const file = await w.call("POST", "/files", { kind: "ticket", name: "t.pdf", type: "application/pdf", data: "JVBERi0xLjQ=" }, a);
  await w.call("GET", `/files/${file.id}`, undefined, b, 403);
  await w.call("PUT", `/cart/${book.id}`, { qty: 1 }, a);
  const [order] = await w.call("POST", "/orders", {}, a);
  await w.call("POST", `/orders/${order.id}/cancel`, {}, b, 404);
  await w.call("POST", `/house/orders/${order.id}/ready`, {}, b, 403);
  await w.call("PATCH", `/house/books/${book.id}`, { title: "x" }, b, 403);
  await w.call("GET", "/admin/users", undefined, owner, 403);
  await w.call("GET", "/me", undefined, "not-a-token", 401);
});

test("the HTTP layer sends security headers and refuses plain HTTP when asked", async () => {
  const w = world();
  for (const httpsOnly of [false, true]) {
    const server = createApp(w.deps, { origin: "http://localhost:5173", httpsOnly }).listen(0);
    const { port } = server.address() as { port: number };
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/health`);
    server.close();
    assert.equal(res.status, httpsOnly ? 403 : 200);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.ok(res.headers.get("strict-transport-security"));
    assert.equal(res.headers.get("x-powered-by"), null);
  }
});
