import { z } from "zod";
import { fail, input, notFound, optional, route, text, type Ctx, me } from "./http.js";
import { halls } from "./catalog.js";
import { notify, type UsageEvent } from "./shared.js";
import type { Book, Publisher, User } from "./types.js";
import { randomHex } from "./util.js";

const decision = z.object({ approve: z.boolean(), reason: optional(400) });
function decide(c: Ctx) {
  const data = input(c, decision);
  if (!data.approve && !data.reason) fail(400, "اكتب سبب الرفض.", "Give a reason for rejecting.");
  return data;
}

route("GET", "/admin/queue", "admin", async (c) => {
  const publishers = await c.store.find<Publisher>("publishers", { status: "pending" });
  const owners = await c.store.find<User>("users", { role: "publisher_owner" });
  const books = await c.store.find<Book>("books", { pdfStatus: "pending" });
  return {
    publishers: publishers.map((p) => ({ ...p, owner: owners.find((o) => o.id === p.ownerId)?.name ?? "" })),
    authors: await c.store.find("applications", { status: "pending" }),
    events: await c.store.find("fairEvents", { status: "pending" }),
    reports: await c.store.find("reports", { done: false }),
    pdfs: books.map(({ id, title, author }) => ({ id, title, author })),
    booths: await c.store.find("boothRequests", { done: false }),
  };
});

route("POST", "/admin/publishers/:id", "admin", async (c) => {
  const data = decide(c);
  const p = await c.store.get<Publisher>("publishers", c.params.id);
  if (!p || p.status !== "pending") return notFound();
  const status = data.approve ? "approved" : "rejected";
  await c.store.update("publishers", p.id, { status, reason: data.reason }, { status: "pending" });
  const owner = await c.store.get<User>("users", p.ownerId);
  if (owner) {
    const ar = data.approve ? `اتفعّل حساب ${p.name}.` : `طلب ${p.name} محتاج تعديل: ${data.reason}`;
    await notify(
      c,
      [owner.id],
      "orders",
      ar,
      data.approve ? `${p.name} is approved.` : `${p.name} needs changes: ${data.reason}`,
      "/",
    );
    await c.sendEmail(owner.email, "حالة طلب دار النشر في BOOKVERSE", ar);
  }
  return {};
});

route("POST", "/admin/authors/:id", "admin", async (c) => {
  const data = decide(c);
  const application = await c.store.get<{ id: string; penName: string; bio: string }>("applications", c.params.id);
  if (!application) return notFound();
  await c.store.update("applications", application.id, {
    status: data.approve ? "approved" : "rejected",
    reason: data.reason,
  });
  if (data.approve)
    await c.store.update("users", application.id, {
      isAuthor: true,
      penName: application.penName,
      bio: application.bio,
    });
  await notify(
    c,
    [application.id],
    "community",
    data.approve ? "اتفعّل حساب الكاتب." : `طلب حساب الكاتب اترفض: ${data.reason}`,
    data.approve ? "Your author account is active." : `Author request declined: ${data.reason}`,
    "/settings",
  );
  return {};
});

route("POST", "/admin/events/:id", "admin", async (c) => {
  const data = decide(c);
  const event = await c.store.get<{ id: string; title: string; publisherId: string }>("fairEvents", c.params.id);
  if (!event) return notFound();
  await c.store.update("fairEvents", event.id, { status: data.approve ? "approved" : "rejected" });
  if (data.approve) {
    const followers = await c.store.find<{ id: string; userId: string }>("follows", { targetId: event.publisherId });
    await notify(
      c,
      followers.map((f) => f.userId),
      "events",
      `فعالية جديدة: ${event.title}.`,
      `New event: ${event.title}.`,
      "/events",
    );
  }
  return {};
});

route("POST", "/admin/pdfs/:id", "admin", async (c) => {
  const data = decide(c);
  if (
    !(await c.store.update(
      "books",
      c.params.id,
      { pdfStatus: data.approve ? "approved" : "rejected" },
      { pdfStatus: "pending" },
    ))
  )
    notFound();
  return {};
});

route("POST", "/admin/reports/:id", "admin", async (c) => {
  const { remove } = input(c, z.object({ remove: z.boolean() }));
  const report = await c.store.get<{ id: string; type: string; targetId: string; userId: string }>(
    "reports",
    c.params.id,
  );
  if (!report) return notFound();
  if (remove) await c.store.update(`${report.type}s`, report.targetId, { hidden: true });
  await c.store.update("reports", report.id, { done: true });
  await notify(
    c,
    [report.userId],
    "community",
    remove ? "اتحذف المحتوى اللي بلّغت عنه." : "راجعنا البلاغ وقررنا إبقاء المحتوى.",
    remove ? "The content you reported was removed." : "We reviewed your report and kept the content.",
    "/community",
  );
  return {};
});

route("POST", "/admin/booth-requests/:id", "admin", async (c) => {
  await c.store.update("boothRequests", c.params.id, { done: true });
  return {};
});

// Hall maps: edit a draft, then publish it as a new version.
route("GET", "/admin/halls", "admin", async (c) => {
  const claims = await c.store.find<{ id: string; publisherId: string }>("claims");
  const names = new Map((await c.store.find<Publisher>("publishers")).map((p) => [p.id, p.name]));
  return {
    halls: await halls(c),
    owners: Object.fromEntries(claims.map((x) => [x.id, names.get(x.publisherId) ?? ""])),
  };
});
route("PUT", "/admin/halls/:id", "admin", async (c) => {
  const booth = z.object({
    code: z
      .string()
      .trim()
      .regex(/^[A-Z0-9-]{1,8}$/),
    row: z.number().int().min(0).max(19),
    col: z.number().int().min(0).max(19),
  });
  const data = input(c, z.object({ booths: z.array(booth).max(400), publish: z.boolean() }));
  if (new Set(data.booths.map((b) => b.code)).size !== data.booths.length)
    fail(400, "رقم جناح متكرر.", "Duplicate booth number.");
  if (new Set(data.booths.map((b) => `${b.row}:${b.col}`)).size !== data.booths.length)
    fail(400, "جناحين في نفس المكان.", "Two booths share a position.");
  const hall = (await halls(c)).find((h) => h.id === c.params.id);
  if (!hall) await c.store.insert("halls", { id: c.params.id, version: 0, booths: [], draft: [] });
  await c.store.update("halls", c.params.id, {
    draft: data.booths,
    ...(data.publish ? { booths: data.booths, version: (hall?.version ?? 0) + 1 } : {}),
  });
  return {};
});

/** Assign or move a publisher booth after approval. */
route("POST", "/admin/assign", "admin", async (c) => {
  const data = input(
    c,
    z.object({ publisherId: text(40), hall: text(4), code: text(8), release: z.boolean().default(false) }),
  );
  const p = await c.store.get<Publisher>("publishers", data.publisherId);
  if (!p) return notFound();
  const id = `${data.hall}:${data.code}`;
  const others = p.booths.filter((b) => !(b.hall === data.hall && b.code === data.code));
  if (data.release) await c.store.remove("claims", id);
  else {
    const taken = await c.store.get<{ id: string; publisherId: string }>("claims", id);
    if (taken && taken.publisherId !== p.id) fail(409, "الجناح محجوز.", "That booth is taken.");
    await c.store.insert("claims", { id, publisherId: p.id });
    others.push({ id: randomHex(6), name: "جناح", hall: data.hall, code: data.code });
  }
  await c.store.update("publishers", p.id, { booths: others });
  return {};
});

route("GET", "/admin/users", "admin", async (c) =>
  (await c.store.find<User>("users")).map(({ id, name, email, role, isAuthor, publisherId }) => ({
    id,
    name,
    email,
    publisherId,
    role: isAuthor ? "author" : role,
      ...(me(c).email === "try-admin@demo.bookverse" && { email: `${email.slice(0, 2)}…` }),
  })),
);

/** Stops an approved publisher or author at any time. Their books or posts disappear from view. */
route("POST", "/admin/suspend", "admin", async (c) => {
  const data = input(c, z.object({ kind: z.enum(["publisher", "author"]), id: text(40), reason: text(300, 2) }));
  if (data.kind === "publisher") {
    const p = await c.store.get<Publisher>("publishers", data.id);
    if (!p || p.status !== "approved") return notFound();
    await c.store.update("publishers", p.id, { status: "rejected", reason: data.reason });
    await notify(c, [p.ownerId], "orders", `اتوقف ظهور ${p.name}: ${data.reason}`, `${p.name} was suspended: ${data.reason}`, "/");
  } else {
    const user = await c.store.get<User>("users", data.id);
    if (!user?.isAuthor) return notFound();
    await c.store.update("users", user.id, { isAuthor: false });
    await c.store.update("applications", user.id, { status: "rejected", reason: data.reason });
    await notify(c, [user.id], "community", `اتوقف حساب الكاتب: ${data.reason}`, `Author account suspended: ${data.reason}`, "/settings");
  }
  return {};
});

/** Removes the made-up publishers, books and accounts that were used to try the app. */
route("POST", "/admin/remove-samples", "admin", async (c) => {
  const houses = (await c.store.find<Publisher>("publishers")).filter((p) => p.id.startsWith("demo-"));
  const bookIds = new Set<string>();
  for (const p of houses) {
    for (const book of await c.store.find<Book>("books", { publisherId: p.id })) {
      bookIds.add(book.id);
      await c.store.remove("books", book.id);
    }
    for (const booth of p.booths) await c.store.remove("claims", `${booth.hall}:${booth.code}`);
    for (const event of await c.store.find("fairEvents", { publisherId: p.id })) await c.store.remove("fairEvents", event.id);
    await c.store.remove("publishers", p.id);
  }
  const accounts = (await c.store.find<User>("users")).filter(
    (u) => u.email.endsWith("@demo.bookverse") && u.role !== "admin",
  );
  const gone = new Set(accounts.map((u) => u.id));
  for (const name of ["sessions", "posts", "shelves", "wishlist", "cart", "circles"])
    for (const row of await c.store.find<{ id: string; userId?: string; bookId?: string; ownerId?: string }>(name))
      if (gone.has(row.userId ?? row.ownerId ?? "") || bookIds.has(row.bookId ?? "")) await c.store.remove(name, row.id);
  for (const user of accounts) {
    await c.store.remove("users", user.id);
    await c.store.remove("emails", user.email);
  }
  return { publishers: houses.length, books: bookIds.size };
});

route("GET", "/admin/publishers", "admin", async (c) =>
  (await c.store.find<Publisher>("publishers", { status: "approved" })).map(({ id, name, booths }) => ({
    id,
    name,
    booths,
  })),
);

/** Aggregated, anonymous numbers from visitors who allowed statistics. */
route("GET", "/admin/stats", "admin", async (c) => {
  const days = Math.min(Math.max(Number(c.query.days) || 7, 1), 90);
  const since = c.now() - days * 86400_000;
  const events = (await c.store.find<UsageEvent>("events")).filter((e) => e.at >= since);
  const books = new Map((await c.store.find<Book>("books")).map((b) => [b.id, b.title]));
  const searched = new Map<string, number>();
  const counts: Record<string, number> = {};
  for (const e of events) {
    counts[e.type] = (counts[e.type] ?? 0) + 1;
    if (e.type === "search" && e.q) searched.set(e.q, (searched.get(e.q) ?? 0) + 1);
  }
  return {
    users: (await c.store.find("users")).length,
    books: books.size,
    counts,
    top: [...searched]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([q, count]) => ({ q, count })),
  };
});
