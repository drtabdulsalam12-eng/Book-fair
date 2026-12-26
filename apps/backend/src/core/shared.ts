// Small helpers used by several route files.
import type { Ctx } from "./http.js";
import type { Book, Notification, Publisher, User } from "./types.js";
import { randomHex } from "./util.js";

export async function notify(
  c: Ctx,
  userIds: string[],
  category: Notification["category"],
  ar: string,
  en: string,
  link: string,
) {
  for (const userId of new Set(userIds)) {
    if (category === "events" && (await c.store.get<User>("users", userId))?.settings.eventAlerts === false) continue;
    await c.store.insert<Notification>("notifications", {
      id: randomHex(12),
      userId,
      category,
      ar,
      en,
      link,
      read: false,
      createdAt: c.now(),
    });
  }
}

/** Owner plus the staff allowed to handle the given area. */
export async function houseTeam(c: Ctx, publisherId: string, permission: string) {
  const members = await c.store.find<User>("users", { publisherId });
  return members
    .filter((u) => u.role === "publisher_owner" || u.permissions.includes(permission as never))
    .map((u) => u.id);
}

export async function approvedHouses(c: Ctx) {
  const list = await c.store.find<Publisher>("publishers", { status: "approved" });
  return new Map(list.map((p) => [p.id, p]));
}

/** Books readers may see: published, from an approved publisher. */
export async function publicBooks(c: Ctx) {
  const houses = await approvedHouses(c);
  const books = await c.store.find<Book>("books", { draft: false });
  return { houses, books: books.filter((b) => houses.has(b.publisherId)) };
}

/** Totals only: who read or rated a book is never exposed. */
export async function bookStats(c: Ctx) {
  const map = new Map<string, { readers: number; ratings: number; sum: number }>();
  for (const s of await c.store.find<{ id: string; bookId: string; shelf: string; rating: number }>("shelves")) {
    const t = map.get(s.bookId) ?? { readers: 0, ratings: 0, sum: 0 };
    if (s.shelf === "done") t.readers++;
    if (s.rating) {
      t.ratings++;
      t.sum += s.rating;
    }
    map.set(s.bookId, t);
  }
  return map;
}

export function bookView(
  book: Book,
  publisher: Publisher | undefined,
  percent = 0,
  stats?: { readers: number; ratings: number; sum: number },
) {
  const { pdfFileId, ...rest } = book;
  return {
    ...rest,
    hasPdf: book.pdfStatus === "approved" && Boolean(pdfFileId),
    discount: percent,
    readers: stats?.readers ?? 0,
    ratings: stats?.ratings ?? 0,
    rating: stats?.ratings ? stats.sum / stats.ratings : 0,
    publisher: publisher && { id: publisher.id, name: publisher.name, booths: publisher.booths },
  };
}

export type Offer = { id: string; publisherId: string; bookIds: string[]; percent: number; from: string; to: string };
export async function discounts(c: Ctx) {
  const today = new Date(c.now()).toISOString().slice(0, 10);
  const map = new Map<string, number>();
  for (const offer of await c.store.find<Offer>("offers"))
    if (offer.from <= today && today <= offer.to)
      for (const id of offer.bookIds) map.set(id, Math.max(map.get(id) ?? 0, offer.percent));
  return map;
}

/** Anonymous usage events, recorded only when the visitor allowed statistics. */
export type UsageEvent = { id: string; type: string; bookId: string; publisherId: string; q: string; at: number };
export async function track(c: Ctx, type: string, data: Partial<UsageEvent> = {}) {
  if (!c.user?.consents.stats) return;
  await c.store.insert<UsageEvent>("events", {
    id: randomHex(12),
    type,
    bookId: "",
    publisherId: "",
    q: "",
    at: c.now(),
    ...data,
  });
}
