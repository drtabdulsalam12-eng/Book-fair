import { z } from "zod";
import { fail, house, input, me, notFound, optional, route, text, type Ctx } from "./http.js";
import { halls } from "./catalog.js";
import { houseTeam, notify, type Offer, type UsageEvent } from "./shared.js";
import {
  CATEGORIES,
  LANGUAGES,
  PERMISSIONS,
  type Book,
  type Order,
  type Publisher,
  type StoredFile,
  type User,
} from "./types.js";
import { normalize, randomCode, randomHex, sha256 } from "./util.js";

// Registration: details are saved step by step while the account is a draft.
route("GET", "/house", "user", async (c) => house(c, undefined, false));

route("PATCH", "/house", "user", async (c) => {
  const p = await house(c, "owner", false);
  const data = input(
    c,
    z
      .object({
        name: text(120, 2),
        nameEn: z.string().trim().max(120),
        country: text(60),
        city: text(60),
        about: text(600),
        specialties: z.array(text(30)).max(12),
        phone: z
          .string()
          .trim()
          .regex(/^\+?\d{6,15}$/),
        email: z.string().trim().email(),
      })
      .partial(),
  );
  await c.store.update("publishers", p.id, data);
  return { ...p, ...data };
});

async function claim(c: Ctx, p: Publisher, hall: string, code: string) {
  const exists = (await halls(c)).find((h) => h.id === hall)?.booths.some((b) => b.code === code);
  if (!exists) fail(400, "الجناح مش موجود في الصالة دي.", "That booth is not in this hall.");
  const id = `${hall}:${code}`;
  if (!(await c.store.insert("claims", { id, publisherId: p.id }))) {
    const taken = await c.store.get<{ id: string; publisherId: string }>("claims", id);
    if (taken?.publisherId !== p.id) fail(409, "الجناح محجوز لدار تانية.", "That booth is taken by another publisher.");
  }
}

route("GET", "/house/free-booths", "user", async (c) => {
  const p = await house(c, "owner", false);
  const claims = await c.store.find<{ id: string; publisherId: string }>("claims");
  const taken = new Set(claims.map((x) => x.id));
  void p;
  return (await halls(c)).map((h) => ({
    hall: h.id,
    codes: h.booths.filter((b) => !taken.has(`${h.id}:${b.code}`)).map((b) => b.code),
  }));
});

route("POST", "/house/booths", "user", async (c) => {
  const p = await house(c, "owner", false);
  if (p.status === "approved")
    fail(
      409,
      "تغيير الأجنحة بعد الموافقة بيتطلب من الإدارة.",
      "After approval, booth changes go through the administrator.",
    );
  const data = input(c, z.object({ name: text(60), hall: text(4), code: text(8) }));
  if (p.booths.length >= 10) fail(400, "١٠ أجنحة كحد أقصى.", "Ten booths at most.");
  await claim(c, p, data.hall, data.code);
  const booths = [
    ...p.booths.filter((b) => !(b.hall === data.hall && b.code === data.code)),
    { id: randomHex(6), ...data },
  ];
  await c.store.update("publishers", p.id, { booths });
  return booths;
});
route("DELETE", "/house/booths/:id", "user", async (c) => {
  const p = await house(c, "owner", false);
  if (p.status === "approved") fail(409, "اطلب التغيير من الإدارة.", "Ask the administrator for this change.");
  const booth = p.booths.find((b) => b.id === c.params.id);
  if (!booth) return notFound();
  await c.store.remove("claims", `${booth.hall}:${booth.code}`);
  await c.store.update("publishers", p.id, { booths: p.booths.filter((b) => b !== booth) });
  return {};
});

/** "My booth is not listed", or a booth change after approval. */
route("POST", "/house/booth-request", "user", async (c) => {
  const p = await house(c, "owner", false);
  const data = input(c, z.object({ note: text(300) }));
  await c.store.insert("boothRequests", {
    id: randomHex(12),
    publisherId: p.id,
    name: p.name,
    note: data.note,
    done: false,
  });
  return {};
});

route("POST", "/house/submit", "user", async (c) => {
  const p = await house(c, "owner", false);
  if (p.status === "approved" || p.status === "pending") fail(409, "الطلب مبعوت بالفعل.", "Already submitted.");
  const data = input(
    c,
    z.object({ license: text(60), idCard: text(60), rights: z.literal(true), terms: z.literal(true) }),
  );
  if (!p.name || !p.about || !p.city || !p.booths.length)
    fail(400, "كمّل بيانات الدار والجناح الأول.", "Complete the publisher details and booth first.");
  const docs: Publisher["docs"] = [];
  for (const [kind, id] of [
    ["license", data.license],
    ["id", data.idCard],
  ] as const) {
    const file = await c.store.get<StoredFile>("files", id);
    if (file?.ownerId !== me(c).id)
      return fail(400, "ارفع المستندات من حسابك.", "Upload the documents from your account.");
    docs.push({ kind, fileId: id, name: file.name });
  }
  await c.store.update("publishers", p.id, { docs, status: "approved", reason: "" });
  const admins = await c.store.find<User>("users", { role: "admin" });
  await notify(
    c,
    admins.map((a) => a.id),
    "orders",
    `طلب دار جديد: ${p.name}.`,
    `New publisher application: ${p.name}.`,
    "/admin/publishers",
  );
  return {};
});

// Catalogue. A book missing a required field is kept as a draft and hidden from readers.
export const bookInput = z.object({
  title: optional(200),
  author: optional(120),
  language: optional(10),
  translated: z.boolean().default(false),
  translator: optional(120),
  pages: z.number().int().min(0).max(100_000).default(0),
  category: optional(30),
  about: optional(300),
  price: z.number().min(0).max(1_000_000).default(0),
  available: z.boolean().default(true),
});
type BookInput = z.infer<typeof bookInput>;

export function missingFields(b: BookInput) {
  const missing: string[] = [];
  if (!b.title) missing.push("title");
  if (!b.author) missing.push("author");
  if (!LANGUAGES.some((l) => l[0] === b.language)) missing.push("language");
  if (!b.pages) missing.push("pages");
  if (!CATEGORIES.some((x) => x[0] === b.category)) missing.push("category");
  if (b.translated && !b.translator) missing.push("translator");
  return missing;
}

function newBook(c: Ctx, publisherId: string, data: BookInput): Book {
  return {
    id: randomHex(12),
    publisherId,
    ...data,
    draft: missingFields(data).length > 0,
    pdfFileId: "",
    pdfStatus: "none",
    createdAt: c.now(),
  };
}
async function ownBook(c: Ctx, publisherId: string) {
  const book = await c.store.get<Book>("books", c.params.id);
  return book && book.publisherId === publisherId ? book : notFound();
}

async function announce(c: Ctx, p: Publisher, count: number) {
  const followers = await c.store.find<{ id: string; userId: string }>("follows", { targetId: p.id });
  await notify(
    c,
    followers.map((f) => f.userId),
    "community",
    `${p.name} أضافت ${count} من الكتب.`,
    `${p.name} added ${count} books.`,
    `/publisher/${p.id}`,
  );
}

route("GET", "/house/books", "user", async (c) => {
  const p = await house(c);
  return (await c.store.find<Book>("books", { publisherId: p.id })).sort((a, b) => b.createdAt - a.createdAt);
});
route("POST", "/house/books", "user", async (c) => {
  const p = await house(c, "books");
  const book = newBook(c, p.id, input(c, bookInput));
  if (!book.title) fail(400, "اسم الكتاب مطلوب.", "The title is required.");
  await c.store.insert("books", book);
  if (!book.draft) await announce(c, p, 1);
  return book;
});
route("PATCH", "/house/books/:id", "user", async (c) => {
  const user = me(c);
  const onlyStock = Object.keys((c.body as object) ?? {}).every((k) => k === "available");
  const p = await house(c, onlyStock && !user.permissions.includes("books") ? "availability" : "books");
  const book = await ownBook(c, p.id);
  const data = input(c, bookInput.partial());
  // zod fills defaults for missing keys, so keep only what the client sent.
  const sent = Object.fromEntries(Object.entries(data).filter(([k]) => k in (c.body as object)));
  const next = { ...book, ...sent } as Book;
  next.draft = missingFields(next).length > 0;
  await c.store.update("books", book.id, next);
  return next;
});
route("DELETE", "/house/books/:id", "user", async (c) => {
  const p = await house(c, "books");
  await c.store.remove("books", (await ownBook(c, p.id)).id);
  return {};
});

route("POST", "/house/books/:id/pdf", "user", async (c) => {
  const p = await house(c, "books");
  const book = await ownBook(c, p.id);
  const data = input(c, z.object({ fileId: text(60), authorConsent: z.literal(true) }));
  const file = await c.store.get<StoredFile>("files", data.fileId);
  if (file?.ownerId !== me(c).id || file.kind !== "pdf") return notFound();
  await c.store.update("books", book.id, { pdfFileId: file.id, pdfStatus: "pending" });
  return {};
});

// Excel import: rows are read literally. Nothing is guessed or filled in by a model.
const HEADERS: Record<string, string[]> = {
  title: ["title", "اسم الكتاب", "العنوان", "الكتاب"],
  author: ["author", "اسم الكاتب", "الكاتب", "المؤلف"],
  language: ["language", "اللغه", "لغه الكتاب"],
  translated: ["translated", "مترجم"],
  translator: ["translator", "المترجم", "اسم المترجم"],
  pages: ["pages", "عدد الصفحات", "الصفحات"],
  category: ["category", "التصنيف"],
  about: ["about", "description", "نبذه", "نبذه عن الكتاب", "الوصف"],
  price: ["price", "السعر"],
};
const lookup = (list: readonly (readonly string[])[], value: string) =>
  list.find((row) => row.some((v) => normalize(v) === normalize(value)))?.[0];

export function readRows(rows: string[][]) {
  const header = (rows[0] ?? []).map((h) => normalize(h));
  const column = Object.fromEntries(
    Object.entries(HEADERS).map(([key, names]) => [
      key,
      header.findIndex((h) => names.some((n) => normalize(n) === h)),
    ]),
  );
  if (column.title < 0) fail(400, "مفيش عمود «اسم الكتاب». استخدم النموذج.", 'No "title" column. Use the template.');
  return rows.slice(1).flatMap((row, index) => {
    if (row.every((cell) => !cell?.trim())) return [];
    const get = (key: string) => (column[key] >= 0 ? (row[column[key]] ?? "").trim() : "");
    const errors: [string, string][] = [];
    const pagesText = normalize(get("pages"));
    const priceText = normalize(get("price"));
    if (!get("title")) errors.push(["اسم الكتاب فاضي", "Title is empty"]);
    if (!get("author")) errors.push(["اسم الكاتب فاضي", "Author is empty"]);
    if (!/^\d+$/.test(pagesText) || !Number(pagesText))
      errors.push(["عدد الصفحات لازم يكون رقم", "Pages must be a number"]);
    const language = lookup(LANGUAGES, get("language")) ?? "";
    if (!language) errors.push(["اللغة غير موجودة في القائمة", "Unknown language"]);
    const category = lookup(CATEGORIES, get("category")) ?? "";
    if (!category) errors.push(["التصنيف غير موجود في القائمة", "Unknown category"]);
    if (priceText && !/^\d+(\.\d+)?$/.test(priceText)) errors.push(["السعر لازم يكون رقم", "Price must be a number"]);
    const translated =
      ["نعم", "ايوه", "yes", "true", "مترجم", "1"].includes(normalize(get("translated"))) || Boolean(get("translator"));
    if (translated && !get("translator")) errors.push(["الكتاب مترجم واسم المترجم فاضي", "Translator name is missing"]);
    if (get("title").length > 200 || get("author").length > 120)
      errors.push(["الاسم أطول من المسموح", "Name is too long"]);
    const book: BookInput = {
      title: get("title"),
      author: get("author"),
      language,
      translated,
      translator: get("translator").slice(0, 120),
      pages: Number(pagesText) || 0,
      category,
      about: get("about").slice(0, 300),
      price: Number(priceText) || 0,
      available: true,
    };
    return [{ line: index + 2, book, errors }];
  });
}

route("POST", "/house/import", "user", async (c) => {
  const p = await house(c, "import");
  const data = input(
    c,
    z.object({
      rows: z
        .array(z.array(z.string().max(2000)).max(40))
        .min(1)
        .max(2001),
      commit: z.boolean(),
    }),
  );
  const parsed = readRows(data.rows);
  const good = parsed.filter((r) => !r.errors.length);
  const existing = await c.store.find<Book>("books", { publisherId: p.id });
  const key = (b: { title: string; author: string }) => `${normalize(b.title)}|${normalize(b.author)}`;
  const known = new Map(existing.map((b) => [key(b), b]));
  let added = 0;
  if (data.commit) {
    for (const { book } of good) {
      const old = known.get(key(book));
      if (old) await c.store.update("books", old.id, { ...book, available: old.available, draft: false });
      else {
        const created = newBook(c, p.id, book);
        await c.store.insert("books", created);
        known.set(key(book), created);
        added++;
      }
    }
    if (added) await announce(c, p, added);
  }
  return {
    total: parsed.length,
    ready: good.length,
    updates: good.filter((r) => existing.some((b) => key(b) === key(r.book))).length,
    errors: parsed.filter((r) => r.errors.length).map((r) => ({ line: r.line, title: r.book.title, errors: r.errors })),
    committed: data.commit,
  };
});

// Reservations handled by the owner and permitted staff.
route("GET", "/house/orders", "user", async (c) => {
  const p = await house(c, "orders");
  return (await c.store.find<Order>("orders", { publisherId: p.id })).sort((a, b) => b.createdAt - a.createdAt);
});
route("POST", "/house/orders/:id/:action", "user", async (c) => {
  const p = await house(c, "orders");
  const order = await c.store.get<Order>("orders", c.params.id);
  if (!order || order.publisherId !== p.id) return notFound();
  const moves = {
    ready: [
      "new",
      `كتبك جاهزة للاستلام من ${p.name}، حجز ${order.number}.`,
      `Your books are ready at ${p.name}, reservation ${order.number}.`,
    ],
    unavailable: [
      "new",
      `الحجز ${order.number} من ${p.name}: الكتاب غير متوفر.`,
      `Reservation ${order.number} at ${p.name}: not available.`,
    ],
    delivered: [
      "ready",
      `${p.name} سلّمت الحجز ${order.number}. أكّد الاستلام.`,
      `${p.name} handed over ${order.number}. Please confirm receipt.`,
    ],
  } as const;
  const move = moves[c.params.action as keyof typeof moves] ?? notFound();
  const [from, ar, en] = move;
  if (!(await c.store.update("orders", order.id, { status: c.params.action }, { status: from })))
    fail(409, "حالة الطلب اتغيرت.", "The order status has changed.");
  if (order.userId) await notify(c, [order.userId], "orders", ar, en, "/orders");
  return {};
});

// Team: invitations and per-person permissions, owner only.
const permissions = z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length);
route("POST", "/house/invites", "user", async (c) => {
  const p = await house(c, "owner");
  const data = input(c, z.object({ boothId: optional(20), permissions }));
  const code = randomCode(6);
  await c.store.insert("invites", {
    id: await sha256(code),
    publisherId: p.id,
    boothId: data.boothId,
    permissions: data.permissions,
    expires: c.now() + 24 * 3600_000,
    used: false,
  });
  // Also mailed to the owner; the code stays on screen, so a mail failure does not block the invite.
  await c
    .sendEmail(me(c).email, "كود دعوة عامل جديد في BOOKVERSE", `الكود: ${code}\nادّيه للعامل. صالح 24 ساعة ويتستخدم مرة واحدة.`)
    .catch(() => false);
  return { code: `${code.slice(0, 3)}-${code.slice(3)}` };
});
route("GET", "/house/staff", "user", async (c) => {
  const p = await house(c, "owner");
  const staff = await c.store.find<User>("users", { publisherId: p.id, role: "publisher_staff" });
  return staff.map(({ id, name, email, permissions, boothId, jobTitle }) => ({ id, name, email, permissions, boothId, jobTitle }));
});
async function staffMember(c: Ctx, publisherId: string) {
  const user = await c.store.get<User>("users", c.params.id);
  return user && user.publisherId === publisherId && user.role === "publisher_staff" ? user : notFound();
}
route("PATCH", "/house/staff/:id", "user", async (c) => {
  const p = await house(c, "owner");
  const user = await staffMember(c, p.id);
  const data = input(c, z.object({ permissions: permissions.optional(), jobTitle: optional(60) }));
  await c.store.update("users", user.id, {
    ...(data.permissions && { permissions: data.permissions }),
    ...(data.jobTitle !== undefined && { jobTitle: data.jobTitle }),
  });
  return {};
});
route("DELETE", "/house/staff/:id", "user", async (c) => {
  const p = await house(c, "owner");
  const user = await staffMember(c, p.id);
  await c.store.update("users", user.id, { role: "reader", publisherId: "", permissions: [], boothId: "" });
  return {};
});

// Offers and events
route("GET", "/house/offers", "user", async (c) =>
  c.store.find<Offer>("offers", { publisherId: (await house(c, "offers")).id }),
);
route("POST", "/house/offers", "user", async (c) => {
  const p = await house(c, "offers");
  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const data = input(
    c,
    z.object({
      bookIds: z.array(text(40)).min(1).max(100),
      percent: z.number().int().min(1).max(90),
      from: day,
      to: day,
    }),
  );
  if (data.to < data.from) fail(400, "تاريخ النهاية قبل البداية.", "The end date is before the start date.");
  const own = new Set((await c.store.find<Book>("books", { publisherId: p.id })).map((b) => b.id));
  if (data.bookIds.some((id) => !own.has(id))) notFound();
  await c.store.insert<Offer>("offers", { id: randomHex(12), publisherId: p.id, ...data });
  return {};
});
route("DELETE", "/house/offers/:id", "user", async (c) => {
  const p = await house(c, "offers");
  const offer = await c.store.get<Offer>("offers", c.params.id);
  if (offer?.publisherId === p.id) await c.store.remove("offers", offer.id);
  return {};
});

route("POST", "/house/events", "user", async (c) => {
  const p = await house(c, "posts");
  const data = input(
    c,
    z.object({
      title: text(120, 3),
      speaker: optional(100),
      hall: text(4),
      date: text(10),
      time: text(5),
      about: optional(400),
    }),
  );
  await c.store.insert("fairEvents", {
    id: randomHex(12),
    publisherId: p.id,
    publisher: p.name,
    status: "pending",
    ...data,
  });
  const admins = await c.store.find<User>("users", { role: "admin" });
  await notify(
    c,
    admins.map((a) => a.id),
    "events",
    `فعالية للمراجعة: ${data.title}.`,
    `Event to review: ${data.title}.`,
    "/admin/events",
  );
  return {};
});

route("GET", "/house/stats", "user", async (c) => {
  const p = await house(c, "stats");
  const since = new Date(c.now()).setHours(0, 0, 0, 0);
  const events = (await c.store.find<UsageEvent>("events", { publisherId: p.id })).filter((e) => e.at >= since);
  const count = (type: string) => events.filter((e) => e.type === type).length;
  const books = new Map((await c.store.find<Book>("books", { publisherId: p.id })).map((b) => [b.id, b.title]));
  const searched = new Map<string, number>();
  for (const e of events)
    if (e.type === "search" && books.has(e.bookId)) searched.set(e.bookId, (searched.get(e.bookId) ?? 0) + 1);
  return {
    views: count("view"),
    searches: count("search"),
    wishes: count("wish"),
    top: [...searched]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, n]) => ({ title: books.get(id)!, count: n })),
  };
});

export { houseTeam };

const image = z.string().max(80_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/);

/** Publisher logo or author photo. Staff always appear with their publisher's logo. */
route("PUT", "/me/avatar", "user", async (c) => {
  const user = me(c);
  const data = input(c, z.object({ image }));
  if (user.role === "publisher_owner") await c.store.update("publishers", (await house(c, "owner")).id, { logo: data.image });
  else if (user.isAuthor) await c.store.update("users", user.id, { avatar: data.image });
  else fail(403, "الصورة للكتّاب ودور النشر.", "Photos are for authors and publishers.");
  return {};
});

route("GET", "/me/avatar", "user", async (c) => {
  const user = me(c);
  if (user.publisherId) return { image: (await c.store.get<{ id: string; logo?: string }>("publishers", user.publisherId))?.logo ?? "" };
  return { image: (await c.store.get<{ id: string; avatar?: string }>("users", user.id))?.avatar ?? "" };
});

/** Stock and sales per book. A copy counts as sold once the order is handed over. */
route("GET", "/house/sales", "user", async (c) => {
  const p = await house(c, "availability");
  const orders = await c.store.find<{ id: string; publisherId: string; status: string; createdAt: number; items: { bookId: string; qty: number }[] }>("orders", { publisherId: p.id });
  const sales: Record<string, { at: number; qty: number }[]> = {};
  for (const o of orders)
    if (o.status === "delivered" || o.status === "received")
      for (const i of o.items) (sales[i.bookId] ??= []).push({ at: o.createdAt, qty: i.qty });
  return sales;
});

route("PUT", "/house/books/:id/stock", "user", async (c) => {
  const p = await house(c, "availability");
  const book = await c.store.get<{ id: string; publisherId: string }>("books", c.params.id);
  if (!book || book.publisherId !== p.id) return notFound();
  await c.store.update("books", book.id, input(c, z.object({ stock: z.number().int().min(0).max(100000) })));
  return {};
});
