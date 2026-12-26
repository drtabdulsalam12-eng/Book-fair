import { z } from "zod";
import { fail, input, me, notFound, optional, route, text, type Ctx } from "./http.js";
import { bookView, discounts, houseTeam, notify, publicBooks, track } from "./shared.js";
import type { Book, Notification, Order, Publisher, ShelfEntry, StoredFile } from "./types.js";
import { randomCode, randomHex } from "./util.js";

async function visibleBook(c: Ctx, id: string) {
  const book = await c.store.get<Book>("books", id);
  const publisher = book && (await c.store.get<Publisher>("publishers", book.publisherId));
  if (!book || book.draft || publisher?.status !== "approved") return notFound();
  return book;
}

async function withBooks<T extends { bookId: string }>(c: Ctx, rows: T[]) {
  const { houses, books } = await publicBooks(c);
  const off = await discounts(c);
  const byId = new Map(books.map((b) => [b.id, b]));
  return rows.flatMap((row) => {
    const book = byId.get(row.bookId);
    return book ? [{ ...row, book: bookView(book, houses.get(book.publisherId), off.get(book.id)) }] : [];
  });
}

// Wishlist
route("GET", "/wishlist", "user", async (c) =>
  withBooks(c, await c.store.find<{ id: string; userId: string; bookId: string }>("wishlist", { userId: me(c).id })),
);
route("PUT", "/wishlist/:bookId", "user", async (c) => {
  const user = me(c);
  const book = await visibleBook(c, c.params.bookId);
  if (await c.store.insert("wishlist", { id: `${user.id}:${book.id}`, userId: user.id, bookId: book.id }))
    await track(c, "wish", { bookId: book.id, publisherId: book.publisherId });
  return {};
});
route("DELETE", "/wishlist/:bookId", "user", async (c) => {
  await c.store.remove("wishlist", `${me(c).id}:${c.params.bookId}`);
  return {};
});

/** Called when the reader marks the booth they are standing at. */
route("POST", "/here", "user", async (c) => {
  const user = me(c);
  const spot = input(c, z.object({ hall: text(4), code: text(8) }));
  if (!user.settings.proximity) return { books: [] };
  const wished = await withBooks(
    c,
    await c.store.find<{ id: string; bookId: string }>("wishlist", { userId: user.id }),
  );
  const here = wished.filter((w) => w.book.publisher?.booths.some((b) => b.hall === spot.hall && b.code === spot.code));
  for (const w of here) {
    const id = `near:${user.id}:${w.bookId}:${new Date(c.now()).toISOString().slice(0, 10)}`;
    await c.store.insert<Notification>("notifications", {
      id,
      userId: user.id,
      category: "wishlist",
      ar: `كتاب من أمنياتك هنا: «${w.book.title}» في جناح ${spot.code}، ${w.book.publisher!.name}.`,
      en: `A wishlist book is here: "${w.book.title}" at booth ${spot.code}, ${w.book.publisher!.name}.`,
      link: `/book/${w.bookId}`,
      read: false,
      createdAt: c.now(),
    });
  }
  return { books: here.map((w) => w.book.title) };
});

// Shared wishlists
type Shared = { id: string; members: string[]; meet: string };
async function sharedView(c: Ctx, list: Shared) {
  const items: { bookId: string; by: string }[] = [];
  const members: { id: string; name: string }[] = [];
  for (const id of list.members) {
    const user = await c.store.get<{ id: string; name: string }>("users", id);
    if (!user) continue;
    members.push({ id, name: user.name });
    for (const w of await c.store.find<{ id: string; bookId: string }>("wishlist", { userId: id }))
      items.push({ bookId: w.bookId, by: user.name });
  }
  return { code: list.id, meet: list.meet, members, items: await withBooks(c, items) };
}
route("GET", "/shared", "user", async (c) => {
  const all = await c.store.find<Shared>("shared");
  const mine = all.find((l) => l.members.includes(me(c).id));
  return mine ? sharedView(c, mine) : null;
});
route("POST", "/shared", "user", async (c) => {
  const user = me(c);
  const data = input(c, z.object({ code: optional(12) }));
  const all = await c.store.find<Shared>("shared");
  if (all.some((l) => l.members.includes(user.id)))
    fail(409, "أنت في قائمة مشتركة بالفعل.", "You are already in a shared list.");
  if (!data.code) {
    const list: Shared = { id: randomCode(8), members: [user.id], meet: "" };
    await c.store.insert("shared", list);
    return sharedView(c, list);
  }
  const list = all.find((l) => l.id === data.code.toUpperCase());
  if (!list || list.members.length >= 6) return fail(404, "الدعوة غير متاحة.", "This invite is not available.");
  list.members.push(user.id);
  await c.store.update("shared", list.id, { members: list.members });
  return sharedView(c, list);
});
route("PATCH", "/shared", "user", async (c) => {
  const data = input(c, z.object({ meet: optional(80), leave: z.boolean().default(false) }));
  const list = (await c.store.find<Shared>("shared")).find((l) => l.members.includes(me(c).id));
  if (!list) return notFound();
  const members = data.leave ? list.members.filter((m) => m !== me(c).id) : list.members;
  if (!members.length) await c.store.remove("shared", list.id);
  else await c.store.update("shared", list.id, { members, meet: data.meet || list.meet });
  return {};
});

// Shelves
route("GET", "/shelves", "user", async (c) =>
  withBooks(c, await c.store.find<ShelfEntry>("shelves", { userId: me(c).id })),
);
route("PUT", "/shelves/:bookId", "user", async (c) => {
  const user = me(c);
  const data = input(
    c,
    z.object({
      shelf: z.enum(["want", "reading", "done"]).optional(),
      page: z.number().int().min(0).max(100_000).optional(),
      rating: z.number().int().min(0).max(5).optional(),
    }),
  );
  const book = await visibleBook(c, c.params.bookId);
  const id = `${user.id}:${book.id}`;
  await c.store.insert<ShelfEntry>("shelves", {
    id,
    userId: user.id,
    bookId: book.id,
    shelf: "want",
    page: 0,
    rating: 0,
    purchased: false,
  });
  const current = (await c.store.get<ShelfEntry>("shelves", id))!;
  const next = { ...current, ...data, page: Math.min(data.page ?? current.page, book.pages) };
  if (data.rating && next.shelf !== "done")
    fail(400, "التقييم بعد ما تخلّص الكتاب.", "Rate the book after finishing it.");
  await c.store.update("shelves", id, next);
  return next;
});
route("DELETE", "/shelves/:bookId", "user", async (c) => {
  await c.store.remove("shelves", `${me(c).id}:${c.params.bookId}`);
  return {};
});

// Cart and reservations. Payment happens at the booth, never in the app.
type Cart = { id: string; userId: string; items: { bookId: string; qty: number }[] };
const cartOf = async (c: Ctx) =>
  (await c.store.get<Cart>("cart", me(c).id)) ?? { id: me(c).id, userId: me(c).id, items: [] };

route("GET", "/cart", "user", async (c) => withBooks(c, (await cartOf(c)).items));
route("PUT", "/cart/:bookId", "user", async (c) => {
  const { qty } = input(c, z.object({ qty: z.number().int().min(0).max(10) }));
  const cart = await cartOf(c);
  const items = cart.items.filter((i) => i.bookId !== c.params.bookId);
  if (qty) {
    const book = await visibleBook(c, c.params.bookId);
    if (!book.available) fail(409, "الكتاب غير متوفر حالياً.", "The book is not available right now.");
    items.push({ bookId: book.id, qty });
  }
  await c.store.insert("cart", cart);
  await c.store.update("cart", cart.id, { items });
  return {};
});

route("POST", "/orders", "user", async (c) => {
  const user = me(c);
  const cart = await cartOf(c);
  const lines = await withBooks(c, cart.items);
  if (!lines.length) fail(400, "السلة فاضية.", "Your cart is empty.");
  const unavailable = lines.find((l) => !l.book.available);
  if (unavailable)
    fail(
      409,
      `«${unavailable.book.title}» بقى غير متوفر. شيله من السلة.`,
      `"${unavailable.book.title}" is no longer available.`,
    );
  const created: Order[] = [];
  for (const publisherId of new Set(lines.map((l) => l.book.publisherId))) {
    const order: Order = {
      id: randomHex(12),
      number: `R-${randomCode(6)}`,
      userId: user.id,
      customer: user.name,
      publisherId,
      items: lines
        .filter((l) => l.book.publisherId === publisherId)
        .map((l) => ({
          bookId: l.bookId,
          title: l.book.title,
          author: l.book.author,
          qty: l.qty,
          price: Math.round(l.book.price * (100 - l.book.discount)) / 100,
        })),
      status: "new",
      createdAt: c.now(),
    };
    await c.store.insert("orders", order);
    created.push(order);
    await notify(
      c,
      await houseTeam(c, publisherId, "orders"),
      "orders",
      `حجز جديد ${order.number} من ${user.name}.`,
      `New reservation ${order.number} from ${user.name}.`,
      "/house/orders",
    );
  }
  await c.store.update("cart", cart.id, { items: [] });
  return created;
});

route("GET", "/orders", "user", async (c) => {
  const orders = await c.store.find<Order>("orders", { userId: me(c).id });
  const result = [];
  for (const order of orders.sort((a, b) => b.createdAt - a.createdAt)) {
    const p = await c.store.get<Publisher>("publishers", order.publisherId);
    result.push({ ...order, publisher: p && { id: p.id, name: p.name, booths: p.booths } });
  }
  return result;
});

/** The reader cancels an open reservation, or confirms they received the books. */
route("POST", "/orders/:id/:action", "user", async (c) => {
  const user = me(c);
  const order = await c.store.get<Order>("orders", c.params.id);
  if (!order || order.userId !== user.id) return notFound();
  const action = c.params.action;
  const conflict = () => fail(409, "حالة الطلب اتغيرت.", "The order status has changed.");
  if (action === "cancel") {
    if (order.status !== "new" && order.status !== "ready") conflict();
    if (!(await c.store.update("orders", order.id, { status: "cancelled" }, { status: order.status }))) conflict();
    await notify(
      c,
      await houseTeam(c, order.publisherId, "orders"),
      "orders",
      `اتلغى الحجز ${order.number}.`,
      `Reservation ${order.number} was cancelled.`,
      "/house/orders",
    );
  } else if (action === "received") {
    if (!(await c.store.update("orders", order.id, { status: "received" }, { status: "delivered" }))) conflict();
    for (const item of order.items) {
      const id = `${user.id}:${item.bookId}`;
      await c.store.insert<ShelfEntry>("shelves", {
        id,
        userId: user.id,
        bookId: item.bookId,
        shelf: "want",
        page: 0,
        rating: 0,
        purchased: true,
      });
      await c.store.update("shelves", id, { purchased: true });
      await c.store.remove("wishlist", id);
    }
  } else notFound();
  return {};
});

// Ticket wallet: tickets bought elsewhere, kept for the gate.
type Ticket = { id: string; userId: string; holder: string; code: string; fileId: string; date: string };
route("GET", "/tickets", "user", async (c) => c.store.find<Ticket>("tickets", { userId: me(c).id }));
route("POST", "/tickets", "user", async (c) => {
  const user = me(c);
  const data = input(c, z.object({ holder: text(80), code: optional(200), fileId: optional(60), date: optional(10) }));
  if (!data.code && !data.fileId) fail(400, "اكتب كود التذكرة أو ارفع صورتها.", "Enter the ticket code or upload it.");
  if (data.fileId && (await c.store.get<StoredFile>("files", data.fileId))?.ownerId !== user.id) notFound();
  await c.store.insert<Ticket>("tickets", { id: randomHex(12), userId: user.id, ...data });
  return {};
});
route("DELETE", "/tickets/:id", "user", async (c) => {
  const ticket = await c.store.get<Ticket>("tickets", c.params.id);
  if (ticket?.userId === me(c).id) await c.store.remove("tickets", ticket.id);
  return {};
});

// Publisher ratings, once per publisher, after the visit.
route("PUT", "/ratings/publisher/:id", "user", async (c) => {
  const user = me(c);
  const { stars } = input(c, z.object({ stars: z.number().int().min(1).max(5) }));
  const p = await c.store.get<Publisher>("publishers", c.params.id);
  if (!p || p.status !== "approved") return notFound();
  if (!(await c.store.insert("houseRatings", { id: `${user.id}:${p.id}`, userId: user.id, publisherId: p.id, stars })))
    fail(409, "قيّمت الدار دي قبل كده.", "You have already rated this publisher.");
  return {};
});

// Notifications
route("GET", "/notifications", "user", async (c) =>
  (await c.store.find<Notification>("notifications", { userId: me(c).id }))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 60),
);
route("POST", "/notifications/read", "user", async (c) => {
  for (const n of await c.store.find("notifications", { userId: me(c).id, read: false }))
    await c.store.update("notifications", n.id, { read: true });
  return {};
});
