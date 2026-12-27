import assert from "node:assert/strict";
import { createUser } from "../src/core/auth.js";
import type { Ctx, Deps } from "../src/core/http.js";
import { handle } from "../src/core/index.js";
import { MemoryStore } from "../src/core/store.js";

export function world() {
  const mail: Record<string, string> = {};
  let clock = Date.parse("2027-01-22T10:00:00Z");
  const deps: Deps = {
    store: new MemoryStore(),
    sendEmail: async (to, _s, body) => Boolean((mail[to] = body)),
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
  async function signIn(email: string, password: string) {
    const first = await call("POST", "/auth/login", { login: email, password });
    if (!first.twoStep) return first.token as string;
    return (await call("POST", "/auth/two-step", { email: first.twoStep, code: code(first.twoStep) })).token as string;
  }
  async function admin() {
    await createUser(deps as Ctx, { name: "Admin", email: "admin@t.eg", role: "admin", verified: true }, "admin-password-1");
    return signIn("admin@t.eg", "admin-password-1");
  }
  async function publisher(email = "house@t.eg", booth = "B14") {
    const owner = await account(email, "publisher_owner", "مسؤول الدار");
    await call("PATCH", "/house", { name: "دار ورّاق", about: "نشر", city: "القاهرة" }, owner);
    await call("POST", "/house/booths", { name: "الرئيسي", hall: "2", code: booth }, owner);
    const file = await call("POST", "/files", { kind: "doc", name: "l.pdf", type: "application/pdf", data: "JVBERi0xLjQ=" }, owner);
    await call("POST", "/house/submit", { license: file.id, idCard: file.id, rights: true, terms: true }, owner);
    const boss = await admin().catch(() => signIn("admin@t.eg", "admin-password-1"));
    const queue = await call("GET", "/admin/queue", undefined, boss);
    await call("POST", `/admin/publishers/${queue.publishers[0].id}`, { approve: true }, boss);
    return { owner, boss, id: queue.publishers[0].id as string };
  }
  return { deps, call, account, publisher, code, tick: (ms: number) => (clock += ms) };
}

export const sheet = [
  ["اسم الكتاب", "اسم الكاتب", "اللغة", "مترجم", "عدد الصفحات", "التصنيف", "نبذة"],
  ["الفلسفة في الحياة اليومية", "منى عبد الحميد", "عربي", "لا", "٩٦", "فلسفة", "أسئلة يومية"],
  ["ليل القاهرة", "ماجد عطا", "عربي", "", "312", "رواية", ""],
  ["كتاب ناقص", "فلان", "عربي", "", "كتير", "طبخ", ""],
];
