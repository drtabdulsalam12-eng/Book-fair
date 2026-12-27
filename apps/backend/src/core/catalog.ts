import { z } from "zod";
import { fail, forbidden, input, me, notFound, route, text, type Ctx } from "./http.js";
import { approvedHouses, bookStats, bookView, discounts, publicBooks, track } from "./shared.js";
import { defaultHalls } from "./map.js";
import type { Book, Hall, Publisher, StoredFile, User } from "./types.js";
import { normalize } from "./util.js";

export type Search = {
  q?: string;
  category?: string;
  language?: string; translated?: boolean;
  minPages?: number;
  maxPages?: number;
  publisherId?: string;
};

export function matchBook(book: Book, publisher: Publisher, s: Search) {
  if (s.category && book.category !== s.category) return false;
  if (s.language && book.language !== s.language) return false;
  if (s.translated !== undefined && book.translated !== s.translated) return false;
  if (s.publisherId && book.publisherId !== s.publisherId) return false;
  if (s.minPages && book.pages < s.minPages) return false;
  if (s.maxPages && book.pages > s.maxPages) return false;
  if (!s.q) return true;
  const haystack = normalize(
    `${book.title} ${book.author} ${publisher.name} ${publisher.nameEn} ${book.about} ${book.translator}`,
  );
  return normalize(s.q)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export async function searchBooks(c: Ctx, s: Search) {
  const { houses, books } = await publicBooks(c);
  const off = await discounts(c);
  const stats = await bookStats(c);
  return books
    .filter((b) => matchBook(b, houses.get(b.publisherId)!, s))
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((b) => bookView(b, houses.get(b.publisherId), off.get(b.id), stats.get(b.id)));
}

export async function halls(c: Ctx) {
  let list = await c.store.find<Hall>("halls");
  if (!list.length) {
    for (const hall of defaultHalls()) await c.store.insert("halls", hall);
    list = await c.store.find<Hall>("halls");
  }
  return list.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
}

route("GET", "/books", "public", async (c) => {
  const q = c.query;
  const s: Search = {
    q: q.q?.slice(0, 100),
    category: q.category,
    language: q.language,
    translated: q.translated === "1" ? true : q.translated === "0" ? false : undefined,
    minPages: Number(q.minPages) || undefined,
    maxPages: Number(q.maxPages) || undefined,
    publisherId: q.publisherId,
  };
  const results = await searchBooks(c, s);
  if (s.q)
    await track(c, "search", { q: s.q, bookId: results[0]?.id ?? "", publisherId: results[0]?.publisherId ?? "" });
  return results.slice(0, 200);
});

route("GET", "/books/:id", "public", async (c) => {
  const book = await c.store.get<Book>("books", c.params.id);
  const publisher = book && (await c.store.get<Publisher>("publishers", book.publisherId));
  if (!book || book.draft || publisher?.status !== "approved") return notFound();
  await track(c, "view", { bookId: book.id, publisherId: book.publisherId });
  return bookView(book, publisher, (await discounts(c)).get(book.id), (await bookStats(c)).get(book.id));
});

route("GET", "/publishers", "public", async (c) => {
  const houses = await approvedHouses(c);
  return [...houses.values()].map(({ id, name, nameEn, about, specialties, booths }) => ({
    id,
    name,
    nameEn,
    about,
    specialties,
    booths,
  }));
});

route("GET", "/publishers/:id", "public", async (c) => {
  const p = await c.store.get<Publisher>("publishers", c.params.id);
  if (!p || p.status !== "approved") return notFound();
  const followers = await c.store.find("follows", { targetId: p.id });
  const ratings = await c.store.find<{ id: string; stars: number }>("houseRatings", { publisherId: p.id });
  return {
    id: p.id,
    name: p.name,
    about: p.about,
    city: p.city,
    country: p.country,
    phone: p.phone,
    booths: p.booths,
    followers: followers.length,
    following: followers.some((f) => (f as { userId?: string }).userId === c.user?.id),
    rating: ratings.length ? ratings.reduce((sum, r) => sum + r.stars, 0) / ratings.length : 0,
    ratings: ratings.length,
    books: await searchBooks(c, { publisherId: p.id }),
  };
});

route("GET", "/halls", "public", async (c) => (await halls(c)).map(({ draft: _, ...h }) => h));

route("GET", "/events", "public", async (c) => {
  const list = await c.store.find<{ id: string; status: string; date: string; time: string }>("fairEvents", {
    status: "approved",
  });
  return list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
});

route("GET", "/offers", "public", async (c) => Object.fromEntries(await discounts(c)));

/** In-app reading: approved files only, for signed-in users. */
route("GET", "/books/:id/pdf", "user", async (c) => {
  const user = me(c);
  const book = await c.store.get<Book>("books", c.params.id);
  if (!book) return notFound();
  const staff = user.publisherId === book.publisherId || user.role === "admin";
  const publisher = await c.store.get<Publisher>("publishers", book.publisherId);
  if ((book.pdfStatus !== "approved" || book.draft || publisher?.status !== "approved") && !staff) forbidden();
  const file = await c.store.get<StoredFile>("files", book.pdfFileId);
  return file ? { data: file.data } : notFound();
});

route("POST", "/files", "user", async (c) => {
  const user = me(c);
  const data = input(
    c,
    z.object({
      kind: z.enum(["doc", "pdf", "ticket"]),
      name: text(160),
      type: z.enum(["application/pdf", "image/png", "image/jpeg", "image/webp"]),
      data: z.string().max(4_200_000),
    }),
  );
  if (!/^[A-Za-z0-9+/]+=*$/.test(data.data) || data.data.length * 0.75 > 3 * 1024 * 1024)
    fail(400, "الملف أكبر من ٣ ميجا أو تالف.", "The file is larger than 3 MB or damaged.");
  const signature = { "application/pdf": "JVBER", "image/png": "iVBOR", "image/jpeg": "/9j/", "image/webp": "UklGR" };
  if (!data.data.startsWith(signature[data.type]))
    fail(400, "نوع الملف مش مطابق.", "The file does not match its type.");
  if (data.kind === "pdf" && data.type !== "application/pdf") fail(400, "المطلوب ملف PDF.", "A PDF file is required.");
  const mine = await c.store.find("files", { ownerId: user.id });
  if (mine.length >= 40) fail(400, "وصلت للحد الأقصى من الملفات.", "File limit reached.");
  const file: StoredFile = { id: crypto.randomUUID(), ownerId: user.id, ...data };
  await c.store.insert("files", file);
  return { id: file.id, name: file.name };
});

/** Documents are visible to their uploader and the administrator only. */
route("GET", "/files/:id", "user", async (c) => {
  const user = me(c);
  const file = await c.store.get<StoredFile>("files", c.params.id);
  if (!file) return notFound();
  if (file.ownerId !== user.id && user.role !== "admin") forbidden();
  return { name: file.name, type: file.type, data: file.data };
});

export async function authorName(c: Ctx, id: string) {
  const user = await c.store.get<User>("users", id);
  return user ? user.penName || user.name : "";
}
