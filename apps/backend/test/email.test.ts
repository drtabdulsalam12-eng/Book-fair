import assert from "node:assert/strict";
import { test } from "node:test";
import { world } from "./world.js";

test("the email service is called with the code, and a refusal is reported", async () => {
  process.env.RESEND_API_KEY = "test-key";
  process.env.EMAIL_FROM = "BOOKVERSE <hello@example.com>";
  const { sendEmail } = await import("../src/services.js");
  const real = globalThis.fetch;
  const calls: { url: string; init: RequestInit }[] = [];
  let status = 200;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response("{}", { status });
  }) as typeof fetch;
  try {
    assert.equal(await sendEmail("r@t.eg", "كود", "الكود: 123456"), true);
    assert.equal(calls[0].url, "https://api.resend.com/emails");
    assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer test-key");
    assert.deepEqual(JSON.parse(calls[0].init.body as string).to, ["r@t.eg"]);
    status = 403;
    assert.equal(await sendEmail("r@t.eg", "كود", "x"), false);
  } finally {
    globalThis.fetch = real;
  }
});

test("a resent code replaces the old one", async () => {
  const w = world();
  await w.call("POST", "/auth/register", { name: "قارئ", email: "r@t.eg", password: "password-1234", role: "reader" });
  const first = w.code("r@t.eg");
  await w.call("POST", "/auth/resend", { email: "r@t.eg" });
  const second = w.code("r@t.eg");
  if (first !== second) await w.call("POST", "/auth/verify", { email: "r@t.eg", code: first }, undefined, 400);
  assert.ok((await w.call("POST", "/auth/verify", { email: "r@t.eg", code: second })).token);
});
