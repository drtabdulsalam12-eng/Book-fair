import assert from "node:assert/strict";
import { test } from "node:test";
import { sheet, world } from "./world.js";

test("chat keeps context and only mentions catalogue books", async () => {
  const w = world();
  const { owner } = await w.publisher();
  await w.call("POST", "/house/import", { rows: sheet, commit: true }, owner);
  const reader = await w.account("r@t.eg");
  let context: unknown;
  const say = async (message: string) => {
    const answer = await w.call("POST", "/assistant", { message, context }, reader);
    context = answer.context;
    return answer;
  };
  const titles = (a: any) => a.books.map((b: any) => b.title);

  assert.match((await say("السلام عليكم")).reply.ar, /وعليكم السلام/);
  assert.match((await say("انت انسان؟")).reply.ar, /مش إنسان/);
  assert.deepEqual(titles(await say("عايز رواية")), ["ليل القاهرة"]);
  assert.match((await say("هو فين؟")).reply.ar, /B14/);
  assert.match((await say("كام صفحة؟")).reply.ar, /312/);
  assert.match((await say("عن ايه")).reply.ar, /مش هألّف/);
  assert.deepEqual(titles(await say("حاجة أقصر")), [], "no shorter novel, and nothing invented");
  assert.deepEqual(titles(await say("كتب فلسفه")), ["الفلسفة في الحياة اليومية"]);
  assert.match((await say("غيرهم")).reply.ar, /دول كل اللي لقيتهم/);
  assert.deepEqual(titles(await say("بكام ليل القاهرة")), ["ليل القاهرة"]);
  assert.deepEqual(titles(await say("عندكم كتاب عن الفلسفه اليوميه")), ["الفلسفة في الحياة اليومية"]);
  assert.equal((await say("كتب عن الطبخ الصيني")).books.length, 0);
  assert.match((await say("عايز اموت")).reply.ar, /١٢٣/);
});

test("cover text is matched to the catalogue, with one misread letter allowed", async () => {
  const w = world();
  const { owner } = await w.publisher();
  await w.call("POST", "/house/import", { rows: sheet, commit: true }, owner);
  const reader = await w.account("r@t.eg");
  const found = await w.call("POST", "/assistant/cover", { text: "دار النشر\nليل القاهره\nماحد عطا" }, reader);
  assert.deepEqual(found.books.map((b: any) => b.title), ["ليل القاهرة"]);
  assert.equal((await w.call("POST", "/assistant/cover", { text: "@@ 12" }, reader)).books.length, 0);
});
