import assert from "node:assert/strict";
import { test } from "node:test";
import { createApp } from "../src/app.js";
import { createUser } from "../src/core/auth.js";
import type { Ctx, Deps } from "../src/core/http.js";
import { handle } from "../src/core/index.js";
import { distance, defaultHalls } from "../src/core/map.js";
import { MemoryStore } from "../src/core/store.js";

function world() {
  const mail: Record<string, string> = {};
  let clock = Date.parse("2027-01-22T10:00:00Z");
  const deps: Deps = {
    store: new MemoryStore(),
    sendEmail: async (to, _s, body) => Boolean((mail[to] = body)),
    llm: null,
    hashRounds: 1000,
    now: () => clock,
  };
  const call = async (method: string, path: string, body?: unknown, token?: string, ok = 200) => {
    const [route, search] = path.split("?");
    const res = await handle(deps, { method, path: route, query: Object.fromEntries(new URLSearchParams(search)), body, token });
    assert.equal(res.status, ok, `${method} ${path} → ${res.status} ${JSON.stringify(res.body)}`);
    return res.body as any;
  };
  const code = (email: string) => mail[email].match(/\d{6}/)![0];
  async function account(email: string, role = "reader", name = "مستخدم تجربة") {
    await call("POST", "/auth/register", { name, email, password: "password-1234", role });
    return (await call("POST", "/auth/verify", { email, code: code(email) })).token as string;
  }
  async function admin() {
    await createUser(deps as Ctx, { name: "Admin", email: "admin@t.eg", role: "admin", verified: true }, "admin-password-1");
    return (await call("POST", "/auth/login", { login: "admin@t.eg", password: "admin-password-1" })).token as string;
  }
  async function publisher(email = "house@t.eg", booth = "B14") {
    const owner = await account(email, "publisher_owner", "مسؤول الدار");
    await call("PATCH", "/house", { name: "دار ورّاق", about: "نشر", city: "القاهرة" }, owner);
    await call("POST", "/house/booths", { name: "الرئيسي", hall: "2", code: booth }, owner);
    const file = await call("POST", "/files", { kind: "doc", name: "l.pdf", type: "application/pdf", data: "JVBERi0xLjQ=" }, owner);
    await call("POST", "/house/submit", { license: file.id, idCard: file.id, rights: true, terms: true }, owner);
    const boss = await admin().catch(async () => (await call("POST", "/auth/login", { login: "admin@t.eg", password: "admin-password-1" })).token);
    const queue = await call("GET", "/admin/queue", undefined, boss);
    await call("POST", `/admin/publishers/${queue.publishers[0].id}`, { approve: true }, boss);
    return { owner, boss, id: queue.publishers[0].id as string };
  }
  return { deps, call, account, publisher, code, tick: (ms: number) => (clock += ms) };
}

const sheet = [
  ["اسم الكتاب", "اسم الكاتب", "اللغة", "مترجم", "عدد الصفحات", "التصنيف", "نبذة"],
  ["الفلسفة في الحياة اليومية", "منى عبد الحميد", "عربي", "لا", "٩٦", "فلسفة", "أسئلة يومية"],
  ["ليل القاهرة", "ماجد عطا", "عربي", "", "312", "رواية", ""],
  ["كتاب ناقص", "فلان", "عربي", "", "كتير", "طبخ", ""],
];

test("import keeps only complete rows and invents nothing", async () => {
  const w = world();
  const { owner } = await w.publisher();
  const preview = await w.call("POST", "/house/import", { rows: sheet, commit: false }, owner);
  assert.equal(preview.ready, 2);
  assert.equal(preview.errors[0].line, 4);
  assert.equal((await w.call("GET", "/books")).length, 0);
  await w.call("POST", "/house/import", { rows: sheet, commit: true }, owner);
  await w.call("POST", "/house/import", { rows: sheet, commit: true }, owner);
  assert.equal((await w.call("GET", "/books")).length, 2, "re-import updates instead of duplicating");

  const reader = await w.account("r@t.eg");
  const answer = await w.call("POST", "/assistant", { question: "عايز كتب فلسفة من 50 ل 100 صفحة" }, reader);
  assert.deepEqual(answer.books.map((b: any) => b.title), ["الفلسفة في الحياة اليومية"]);
  assert.equal((await w.call("POST", "/assistant", { question: "كتب عن الطبخ الصيني" }, reader)).count, 0);
});

test("reservation: notify the team, hand over, confirm, lands on the shelf", async () => {
  const w = world();
  const { owner } = await w.publisher();
  await w.call("POST", "/house/import", { rows: sheet, commit: true }, owner);
  const [book] = await w.call("GET", "/books?q=فلسفه");

  const invite = await w.call("POST", "/house/invites", { permissions: ["orders"] }, owner);
  await w.call("POST", `/invites/${invite.code}/join`, { name: "عامل", email: "s@t.eg", password: "password-1234" });
  const staff = (await w.call("POST", "/auth/verify", { email: "s@t.eg", code: w.code("s@t.eg") })).token;
  await w.call("POST", `/invites/${invite.code}/join`, { name: "تاني", email: "x@t.eg", password: "password-1234" }, undefined, 404);
  await w.call("POST", "/house/books", { title: "x" }, staff, 403);
  await w.call("GET", "/house/staff", undefined, staff, 403);

  const reader = await w.account("r@t.eg");
  await w.call("PUT", `/wishlist/${book.id}`, {}, reader);
  await w.call("PUT", `/cart/${book.id}`, { qty: 1 }, reader);
  const [order] = await w.call("POST", "/orders", {}, reader);
  for (const token of [owner, staff])
    assert.ok((await w.call("GET", "/notifications", undefined, token)).some((n: any) => n.ar.includes(order.number)));

  await w.call("POST", `/orders/${order.id}/received`, {}, reader, 409);
  await w.call("POST", `/house/orders/${order.id}/ready`, {}, staff);
  await w.call("POST", `/house/orders/${order.id}/delivered`, {}, staff);
  await w.call("POST", `/orders/${order.id}/received`, {}, reader);
  const shelves = await w.call("GET", "/shelves", undefined, reader);
  assert.equal(shelves[0].purchased, true);
  assert.equal((await w.call("GET", "/wishlist", undefined, reader)).length, 0);
  await w.call("PUT", `/shelves/${book.id}`, { rating: 4 }, reader, 400);
  await w.call("PUT", `/shelves/${book.id}`, { shelf: "done", rating: 4 }, reader);
});

test("a booth belongs to one publisher, and unapproved books stay hidden", async () => {
  const w = world();
  await w.publisher();
  const other = await w.account("b@t.eg", "publisher_owner");
  await w.call("POST", "/house/booths", { name: "x", hall: "2", code: "B14" }, other, 409);
  await w.call("POST", "/house/books", { title: "x" }, other, 403);
});

test("community: like, save, reply, author quote", async () => {
  const w = world();
  const { owner } = await w.publisher();
  await w.call("POST", "/house/import", { rows: sheet, commit: true }, owner);
  const [book] = await w.call("GET", "/books");
  const reader = await w.account("r@t.eg");
  const post = await w.call("POST", "/posts", { text: "قريته", quote: "سطر", bookId: book.id, asPublisher: true }, owner);
  await assert.rejects(w.call("POST", "/posts", { text: "x" }, reader));
  await w.call("POST", "/posts", { text: "من الدار", asPublisher: true }, owner);
  await w.call("PUT", `/posts/${post.id}/like`, {}, owner);
  await w.call("PUT", `/posts/${post.id}/save`, {}, reader);
  await w.call("POST", `/posts/${post.id}/comments`, { text: "رد" }, owner);
  assert.equal((await w.call("GET", "/posts/saved", undefined, reader)).length, 1);
  assert.equal((await w.call("GET", `/posts/${post.id}`, undefined, reader)).replies.length, 1);
});

test("sign-in locks after three failures; reset works signed out", async () => {
  const w = world();
  await w.account("r@t.eg");
  for (let i = 0; i < 3; i++) await w.call("POST", "/auth/login", { login: "r@t.eg", password: "nope" }, undefined, 401);
  await w.call("POST", "/auth/login", { login: "r@t.eg", password: "password-1234" }, undefined, 429);
  w.tick(16 * 60_000);
  await w.call("POST", "/auth/forgot", { email: "r@t.eg" });
  await w.call("POST", "/auth/reset", { email: "r@t.eg", code: w.code("r@t.eg"), password: "another-pass-99" });
  await w.call("POST", "/auth/login", { login: "r@t.eg", password: "another-pass-99" });
});

test("distance grows with rows and halls", () => {
  const halls = defaultHalls();
  const here = { hall: "2", code: "B01" };
  assert.ok(distance(halls, here, { hall: "2", code: "B02" }) < distance(halls, here, { hall: "2", code: "B16" }));
  assert.ok(distance(halls, here, { hall: "2", code: "B16" }) < distance(halls, here, { hall: "3", code: "C16" }));
});

test("HTTP adapter serves the same routes", async () => {
  const w = world();
  const server = createApp(w.deps, { origin: "http://localhost:5173" }).listen(0);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1`;
  assert.equal((await fetch(`${base}/halls`)).status, 200);
  assert.equal((await fetch(`${base}/cart`)).status, 401);
  assert.equal((await fetch(`${base}/admin/queue`)).status, 401);
  server.close();
});
