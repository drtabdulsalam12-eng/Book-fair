// The assistant only ever returns rows from the catalogue. A language model, when configured,
// is used to read the question into filters or to read a cover photo; it never names books.
import { z } from "zod";
import { fail, house, input, me, notFound, optional, route, text, type Ctx } from "./http.js";
import { searchBooks, type Search } from "./catalog.js";
import { CATEGORIES, LANGUAGES, type Book } from "./types.js";
import { normalize } from "./util.js";

const STOP =
  "عايز عاوز عايزه اريد ابغي كتاب كتب عن في من الي لـ ل و يا ممكن رشحلي رشح لي صفحه صفحات اقل اكتر اكثر بالعربي فين انا the a about books book i want in of"
    .split(" ")
    .map(normalize);

export function parseQuestion(question: string): Search {
  let q = normalize(question);
  const s: Search = {};
  const range = q.match(/(\d+)\s*(?:ل|الي|-|لحد|و)\s*ـ?\s*(\d+)/);
  const below = q.match(/(?:اقل من|تحت|under)\s*(\d+)/);
  const above = q.match(/(?:اكتر من|اكثر من|فوق|over)\s*(\d+)/);
  if (range) [s.minPages, s.maxPages] = [Number(range[1]), Number(range[2])];
  if (below) s.maxPages = Number(below[1]);
  if (above) s.minPages = Number(above[1]);
  for (const [id, ar, en] of CATEGORIES)
    for (const name of [
      ar,
      en,
      ...(id === "novel" ? ["روايات", "روايه"] : []),
      ...(id === "psychology" ? ["علم نفس", "علم النفس"] : []),
      ...(id === "children" ? ["اطفال", "للاطفال"] : []),
    ]) {
      const word = normalize(name);
      if (q.includes(word)) {
        s.category = id;
        q = q.replace(word, " ");
      }
    }
  if (/عربي/.test(q)) s.language = "ar";
  if (/انجليزي|english/.test(q)) s.language = "en";
  if (/فرنسي|french/.test(q)) s.language = "fr";
  const words = q
    .replace(/بالعربي|عربي|بالانجليزي|انجليزي|english|بالفرنسي|فرنسي|french|اقل من|اكتر من|اكثر من|\d+/g, " ")
    .split(/[\s،,.؟?!-]+/)
    .map((w) => w.replace(/^ال(?=\S{3,})/, ""))
    .filter((w) => w.length > 2 && !STOP.includes(w) && !STOP.includes(`ال${w}`));
  if (words.length) s.q = words.join(" ");
  return s;
}

const filterSchema = z.object({
  q: z.string().max(100).optional(),
  category: z.enum(CATEGORIES.map((x) => x[0]) as [string, ...string[]]).optional(),
  language: z.enum(LANGUAGES.map((x) => x[0]) as [string, ...string[]]).optional(),
  minPages: z.number().int().positive().optional(),
  maxPages: z.number().int().positive().optional(),
});
const json = (reply: string) => JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));

async function understand(c: Ctx, question: string): Promise<Search> {
  if (c.llm) {
    try {
      const reply = await c.llm.text(
        `Turn a book-fair visitor's question into JSON search filters. Keys, all optional: category (${CATEGORIES.map((x) => x[0]).join(",")}), language (ar,en,fr,other), minPages, maxPages, q (at most 3 Arabic keywords likely to appear in a title or description). Reply with JSON only.`,
        question,
      );
      return filterSchema.parse(json(reply));
    } catch (error) {
      console.warn("Assistant model failed, using keyword rules.", error);
    }
  }
  return parseQuestion(question);
}

route("POST", "/assistant", "user", async (c) => {
  const user = me(c);
  const { question } = input(c, z.object({ question: text(300) }));
  const filters = await understand(c, question);
  let books = await searchBooks(c, filters);
  // Keywords that match nothing are dropped when a category already narrows the search.
  if (!books.length && filters.q && filters.category) books = await searchBooks(c, { ...filters, q: undefined });
  if (user.consents.recommend)
    books.sort((a, b) => Number(user.interests.includes(b.category)) - Number(user.interests.includes(a.category)));
  return { filters, count: books.length, books: books.slice(0, 6) };
});

route("POST", "/assistant/cover", "user", async (c) => {
  if (!c.llm)
    fail(
      503,
      "قراءة الغلاف محتاجة تفعيل الذكاء الاصطناعي على الخادم.",
      "Cover reading needs AI enabled on the server.",
    );
  const data = input(
    c,
    z.object({ image: z.string().max(5_000_000), type: z.enum(["image/png", "image/jpeg", "image/webp"]) }),
  );
  const reply = await c.llm!.readImage(
    'Read the book cover. Reply with JSON only: {"title": "", "author": ""}. Use only text visible on the cover.',
    data.image,
    data.type,
  );
  let title = "";
  try {
    title = String(json(reply).title ?? "");
  } catch {
    title = "";
  }
  return { title, books: title ? (await searchBooks(c, { q: title })).slice(0, 3) : [] };
});

/** Draft a short description from the publisher's own catalogue fields. The publisher reviews it. */
route("POST", "/house/assistant", "user", async (c) => {
  const p = await house(c, "books");
  const data = input(c, z.object({ bookId: text(40), notes: optional(500) }));
  const book = await c.store.get<Book>("books", data.bookId);
  if (!book || book.publisherId !== p.id) return notFound();
  if (!c.llm)
    fail(503, "كتابة النبذة محتاجة تفعيل الذكاء الاصطناعي على الخادم.", "Writing needs AI enabled on the server.");
  const reply = await c.llm!.text(
    "اكتب نبذة عربية لكتاب في ٣٠٠ حرف على الأكثر. اعتمد فقط على البيانات والملاحظات المعطاة، ولا تخترع أحداثًا أو جوائز أو آراء.",
    JSON.stringify({
      title: book.title,
      author: book.author,
      category: book.category,
      pages: book.pages,
      about: book.about,
      notes: data.notes,
    }),
  );
  return { text: reply.trim().slice(0, 300) };
});

// Reading map: what the reader reads most, what is unexplored, and nearby subjects.
const RELATED: Record<string, string[]> = {
  philosophy: ["psychology", "history"],
  psychology: ["philosophy", "science"],
  history: ["biography", "politics"],
  novel: ["poetry", "biography"],
  politics: ["economy", "history"],
  economy: ["politics", "psychology"],
  science: ["philosophy", "children"],
  poetry: ["novel", "arts"],
  arts: ["poetry", "heritage"],
  heritage: ["history", "arts"],
  biography: ["history", "novel"],
  children: ["arts", "science"],
};
route("GET", "/reading-map", "user", async (c) => {
  const user = me(c);
  if (!user.consents.recommend) return { enabled: false, counts: {}, next: [] };
  const books = new Map((await c.store.find<Book>("books")).map((b) => [b.id, b.category]));
  const counts: Record<string, number> = {};
  for (const name of ["shelves", "wishlist"])
    for (const row of await c.store.find<{ id: string; bookId: string }>(name, { userId: user.id })) {
      const category = books.get(row.bookId);
      if (category) counts[category] = (counts[category] ?? 0) + 1;
    }
  const top = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
  const next = [
    ...new Set((top.length ? top : user.interests).flatMap((id) => (RELATED[id] ?? []).map((to) => `${id}>${to}`))),
  ]
    .filter((pair) => !counts[pair.split(">")[1]])
    .slice(0, 3);
  return { enabled: true, counts, next };
});
