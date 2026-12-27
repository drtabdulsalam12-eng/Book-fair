import { z } from "zod";
import { fail, input, me, optional, route, text, type Ctx, notFound } from "./http.js";
import { PERMISSIONS, type Publisher, type StoredFile, type User } from "./types.js";
import { checkPassword, hashPassword, randomCode, randomHex, sha256 } from "./util.js";

const SESSION_MS = 90 * 24 * 3600_000; // The app stays signed in until the person signs out.
const CODE_MS = 15 * 60_000;
const LOCK_MS = 15 * 60_000;

const email = z.string().trim().toLowerCase().email().max(160);
const password = z.string().min(8).max(100);
const phone = z
  .string()
  .trim()
  .regex(/^$|^\+?\d{8,15}$/)
  .default("");

export function publicUser(u: User) {
  const { passwordHash: _, ...rest } = u;
  return rest;
}

export async function session(c: Ctx, user: User) {
  const token = randomHex(32);
  await c.store.insert("sessions", { id: await sha256(token), userId: user.id, expires: c.now() + SESSION_MS });
  return { token, user: publicUser(user) };
}

export async function userFromToken(c: Pick<Ctx, "store" | "now">, token: string) {
  if (!token) return null;
  const row = await c.store.get<{ id: string; userId: string; expires: number }>("sessions", await sha256(token));
  if (!row || row.expires < c.now()) return null;
  return c.store.get<User>("users", row.userId);
}

type Purpose = "verify" | "reset" | "login";
const SUBJECTS: Record<Purpose, string> = {
  verify: "كود تأكيد بريدك في BOOKVERSE",
  reset: "كود تعيين كلمة سر جديدة",
  login: "كود الدخول لحسابك في BOOKVERSE",
};

/** At most eight codes an hour for one address, so nobody can flood an inbox or keep guessing. */
async function throttle(c: Ctx, address: string) {
  const id = await sha256(address);
  const row = await c.store.get<{ id: string; count: number; until: number }>("throttles", id);
  if (row && row.until > c.now()) {
    if (row.count >= 8) fail(429, "طلبت أكواد كتير. جرّب بعد ساعة.", "Too many codes. Try again in an hour.");
    await c.store.update("throttles", id, { count: row.count + 1 });
    return;
  }
  await c.store.remove("throttles", id);
  await c.store.insert("throttles", { id, count: 1, until: c.now() + 3600_000 });
}

async function sendCode(c: Ctx, address: string, purpose: Purpose) {
  await throttle(c, address);
  const code = randomCode(6, "0123456789");
  const id = `${purpose}:${address}`;
  await c.store.remove("codes", id);
  await c.store.insert("codes", { id, hash: await sha256(code), expires: c.now() + CODE_MS, tries: 0 });
  const sent = await c.sendEmail(address, SUBJECTS[purpose], `الكود: ${code}\nصالح لمدة 15 دقيقة.`);
  if (!sent) fail(502, "تعذر إرسال البريد الآن.", "The email could not be sent right now.");
}

async function useCode(c: Ctx, address: string, purpose: Purpose, code: string) {
  const id = `${purpose}:${address}`;
  const row = await c.store.get<{ id: string; hash: string; expires: number; tries: number }>("codes", id);
  const bad = () => fail(400, "الكود غلط أو انتهت صلاحيته.", "Wrong or expired code.");
  if (!row || row.expires < c.now() || row.tries >= 5) return bad();
  if (row.hash !== (await sha256(code))) {
    await c.store.update("codes", id, { tries: row.tries + 1 });
    return bad();
  }
  await c.store.remove("codes", id);
}

export async function createUser(c: Ctx, data: Partial<User> & { name: string; email: string }, secret: string) {
  const user: User = {
    id: randomHex(12),
    phone: "",
    role: "reader",
    verified: false,
    isAuthor: false,
    penName: "",
    bio: "",
    interests: [],
    consents: { recommend: false, stats: false },
    settings: { publicShelves: false, proximity: true, eventAlerts: true },
    publisherId: "",
    permissions: [],
    boothId: "",
    createdAt: c.now(),
    ...data,
    passwordHash: await hashPassword(secret, c.hashRounds),
  };
  if (!(await c.store.insert("emails", { id: user.email, userId: user.id })))
    fail(409, "البريد مسجّل قبل كده.", "That email is already registered.");
  // One person may hold several accounts. Signing in by number opens the first one that took it.
  if (user.phone) await c.store.insert("phones", { id: user.phone, userId: user.id });
  await c.store.insert("users", user);
  return user;
}

const TRY = { reader: "reader", author: "author", owner: "", staff: "staff", admin: "try-admin" } as const;

route("POST", "/auth/try", "public", async (c) => {
  const { as } = input(c, z.object({ as: z.enum(["reader", "author", "owner", "staff", "admin"]) }));
  let user: User | null | undefined;
  if (as === "owner")
    user = (await c.store.find<User>("users", { role: "publisher_owner" })).find((u) => u.publisherId?.startsWith("demo-"));
  else {
    const address = `${TRY[as]}@demo.bookverse`;
    user = (await c.store.find<User>("users", { email: address }))[0];
    if (!user && as === "admin")
      user = await createUser(c, { email: address, name: "أدمن للعرض", role: "admin", verified: true }, randomHex(24));
  }
  if (!user) return notFound();
  return session(c, user);
});

route("POST", "/auth/register", "public", async (c) => {
  const data = input(
    c,
    z.object({ name: text(80, 2), email, phone, password, role: z.enum(["reader", "publisher_owner"]) }),
  );
  const user = await createUser(
    c,
    { name: data.name, email: data.email, phone: data.phone, role: data.role },
    data.password,
  );
  if (data.role === "publisher_owner") {
    const publisher: Publisher = {
      id: randomHex(12),
      ownerId: user.id,
      name: "",
      nameEn: "",
      country: "مصر",
      city: "",
      about: "",
      specialties: [],
      phone: data.phone,
      email: data.email,
      booths: [],
      docs: [],
      status: "draft",
      reason: "",
      createdAt: c.now(),
    };
    await c.store.insert("publishers", publisher);
    await c.store.update("users", user.id, { publisherId: publisher.id });
  }
  await sendCode(c, data.email, "verify");
  return { verify: data.email };
});

route("POST", "/auth/resend", "public", async (c) => {
  const data = input(c, z.object({ email }));
  const [user] = await c.store.find<User>("users", { email: data.email });
  if (user && !user.verified) await sendCode(c, data.email, "verify");
  return {};
});

route("POST", "/auth/verify", "public", async (c) => {
  const data = input(c, z.object({ email, code: text(6, 6) }));
  await useCode(c, data.email, "verify", data.code);
  const [user] = await c.store.find<User>("users", { email: data.email });
  if (!user) return fail(400, "الحساب غير موجود.", "Account not found.");
  await c.store.update("users", user.id, { verified: true });
  return session(c, { ...user, verified: true });
});

route("POST", "/auth/login", "public", async (c) => {
  const data = input(c, z.object({ login: text(160), password: z.string().min(1).max(100) }));
  const login = data.login.toLowerCase();
  // Three wrong tries lock this address out of this account for 15 minutes.
  const lockId = await sha256(`${login}|${c.ip}`);
  const lock = await c.store.get<{ id: string; fails: number; until: number }>("locks", lockId);
  if (lock && lock.until > c.now())
    fail(429, "محاولات كتير. جرّب تاني بعد ١٥ دقيقة.", "Too many attempts. Try again in 15 minutes.");
  const index =
    (await c.store.get<{ id: string; userId: string }>("emails", login)) ??
    (await c.store.get<{ id: string; userId: string }>("phones", login));
  const user = index && (await c.store.get<User>("users", index.userId));
  if (!user || !(await checkPassword(data.password, user.passwordHash))) {
    const fails = (lock && lock.until === 0 ? lock.fails : 0) + 1;
    await c.store.remove("locks", lockId);
    await c.store.insert("locks", { id: lockId, fails, until: fails >= 3 ? c.now() + LOCK_MS : 0 });
    return fail(401, "البيانات مش مظبوطة.", "Wrong sign-in details.");
  }
  await c.store.remove("locks", lockId);
  if (!user.verified) {
    await sendCode(c, user.email, "verify");
    return { verify: user.email };
  }
  // Accounts that control a publisher or the whole app always need the emailed code as well.
  if (needsTwoStep(user)) {
    await sendCode(c, user.email, "login");
    return { twoStep: user.email };
  }
  return session(c, user);
});

export const needsTwoStep = (u: User) => u.role === "admin" || u.role === "publisher_owner" || Boolean(u.settings.twoStep);

/** The second step. A "login" code only exists after the right password was entered. */
route("POST", "/auth/two-step", "public", async (c) => {
  const data = input(c, z.object({ email, code: text(6, 6) }));
  await useCode(c, data.email, "login", data.code);
  const [user] = await c.store.find<User>("users", { email: data.email });
  if (!user) return fail(400, "الحساب غير موجود.", "Account not found.");
  return session(c, user);
});

route("POST", "/auth/logout", "user", async (c) => {
  await c.store.remove("sessions", await sha256(c.token));
  return {};
});

route("POST", "/auth/forgot", "public", async (c) => {
  const data = input(c, z.object({ email }));
  if (await c.store.get("emails", data.email)) await sendCode(c, data.email, "reset");
  return {}; // Same answer whether or not the account exists.
});

route("POST", "/auth/reset", "public", async (c) => {
  const data = input(c, z.object({ email, code: text(6, 6), password }));
  await useCode(c, data.email, "reset", data.code);
  const [user] = await c.store.find<User>("users", { email: data.email });
  if (!user) return fail(400, "الحساب غير موجود.", "Account not found.");
  await c.store.update("users", user.id, {
    passwordHash: await hashPassword(data.password, c.hashRounds),
    verified: true,
  });
  for (const s of await c.store.find("sessions", { userId: user.id })) await c.store.remove("sessions", s.id);
  return {};
});

route("GET", "/me", "user", async (c) => publicUser(me(c)));

route("PATCH", "/me", "user", async (c) => {
  const user = me(c);
  const data = input(
    c,
    z
      .object({
        name: text(80, 2),
        bio: z.string().max(400),
        interests: z.array(text(30)).max(12),
        consents: z.object({ recommend: z.boolean(), stats: z.boolean() }),
        settings: z.object({ publicShelves: z.boolean(), proximity: z.boolean(), eventAlerts: z.boolean(), twoStep: z.boolean().optional() }),
      })
      .partial(),
  );
  await c.store.update("users", user.id, data);
  return publicUser({ ...user, ...data });
});

/** Deletes the account and everything personal. Orders keep no name. */
route("DELETE", "/me", "user", async (c) => {
  const user = me(c);
  if (user.role === "publisher_owner" || user.role === "admin")
    fail(400, "حساب المالك بيتقفل بطلب للإدارة.", "Owner accounts are closed by request to the administrator.");
  const personal = [
    "sessions",
    "cart",
    "shelves",
    "wishlist",
    "notifications",
    "likes",
    "saves",
    "follows",
    "comments",
    "posts",
    "tickets",
    "memberships",
    "houseRatings",
  ];
  for (const name of personal)
    for (const doc of await c.store.find(name, { userId: user.id })) await c.store.remove(name, doc.id);
  for (const file of await c.store.find<StoredFile>("files", { ownerId: user.id }))
    await c.store.remove("files", file.id);
  for (const order of await c.store.find("orders", { userId: user.id }))
    await c.store.update("orders", order.id, { customer: "حساب محذوف", userId: "" });
  await c.store.remove("emails", user.email);
  if (user.phone) await c.store.remove("phones", user.phone);
  await c.store.remove("users", user.id);
  return {};
});

// Staff join with a short-lived code created by the publisher owner.
type Invite = {
  id: string;
  publisherId: string;
  boothId: string;
  permissions: string[];
  expires: number;
  used: boolean;
};
async function invite(c: Ctx, code: string) {
  const row = await c.store.get<Invite>("invites", await sha256(code.toUpperCase().replace(/[^A-Z0-9]/g, "")));
  if (!row || row.used || row.expires < c.now()) return fail(404, "الكود غلط أو انتهى.", "Wrong or expired code.");
  return row;
}
route("GET", "/invites/:code", "public", async (c) => {
  const row = await invite(c, c.params.code);
  const publisher = await c.store.get<Publisher>("publishers", row.publisherId);
  return {
    publisher: publisher?.name ?? "",
    booth: publisher?.booths.find((b) => b.id === row.boothId) ?? null,
    permissions: row.permissions.filter((p) => (PERMISSIONS as readonly string[]).includes(p)),
  };
});
route("POST", "/invites/:code/join", "public", async (c) => {
  const data = input(c, z.object({ name: text(80, 2), email, password, phone }));
  const row = await invite(c, c.params.code);
  if (!(await c.store.update("invites", row.id, { used: true }, { used: false })))
    fail(409, "الكود اتستخدم.", "The code has been used.");
  try {
    const user = await createUser(
      c,
      {
        name: data.name,
        email: data.email,
        phone: data.phone,
        role: "publisher_staff",
        publisherId: row.publisherId,
        boothId: row.boothId,
        permissions: row.permissions as User["permissions"],
      },
      data.password,
    );
    await sendCode(c, user.email, "verify");
    return { verify: user.email };
  } catch (error) {
    await c.store.update("invites", row.id, { used: false });
    throw error;
  }
});
