import { createUser, session } from "./auth.js";
import type { Ctx, Deps } from "./http.js";
import type { User } from "./types.js";
import { handle } from "./index.js";

/** Made-up sample data. An administrator must already exist. */
export async function seed(d: Deps, password: string) {
  const c = d as Ctx;
  const account = (email: string, name: string, extra: object = {}) =>
    createUser(c, { email, name, verified: true, ...extra }, password);
  // The seed opens sessions directly: owners would otherwise be asked for an emailed code.
  const login = async (email: string) => {
    const [user] = await d.store.find<User>("users", { email });
    return (await session(c, user)).token;
  };
  const call = async (method: string, path: string, token: string, body?: unknown) =>
    (await handle(d, { method, path, token, body })).body as any;

  await account("reader@demo.bookverse", "منى", {
    interests: ["philosophy", "history", "novel"],
    consents: { recommend: true, stats: true },
  });
  await account("author@demo.bookverse", "ماجد عطا", {
    isAuthor: true,
    penName: "ماجد عطا",
    bio: "روائي، يكتب عن المدينة والليل.",
  });

  const houses = [
    ["publisher@demo.bookverse", "دار ورّاق", "2", "B14"],
    ["huruf@demo.bookverse", "دار حروف", "1", "A07"],
    ["nile@demo.bookverse", "دار النيل الصغير", "3", "C11"],
  ];
  const books: [number, string, string, number, string, string, number, string?][] = [
    [
      0,
      "الفلسفة في الحياة اليومية",
      "منى عبد الحميد",
      96,
      "philosophy",
      "ar",
      80,
      "مدخل بسيط لأسئلة الفلسفة في تفاصيل يومنا: القرار والوقت والعلاقات.",
    ],
    [0, "عن الحرية والاختيار", "يوسف رشدي", 72, "philosophy", "ar", 60],
    [1, "ما قبل السؤال", "كريم الشاذلي", 64, "philosophy", "ar", 55],
    [1, "ليل القاهرة الطويل", "ماجد عطا", 312, "novel", "ar", 140, "حكاية ليلة واحدة في مدينة لا تنام."],
    [1, "أيام بلا نهار", "ماجد عطا", 180, "novel", "ar", 110],
    [2, "مدخل قصير إلى المنطق", "نادية فؤاد", 88, "philosophy", "ar", 70],
    [2, "حكاية النهر", "هالة صبري", 40, "children", "ar", 45],
    [0, "موجز تاريخ القاهرة", "سلمى الجندي", 224, "history", "ar", 120],
    [0, "Thinking in Small Steps", "Nour Adel", 120, "philosophy", "en", 90],
    [2, "نجوم فوق السطح", "أحمد سمير", 56, "science", "ar", 50],
  ];
  const [boss] = await d.store.find<User>("users", { role: "admin" });
  const admin = (await session(c, boss)).token;
  const tokens: string[] = [];
  for (const [email, name, hall, code] of houses) {
    await account(email, `مسؤول ${name}`, { role: "publisher_owner", publisherId: `demo-${code}` });
    const [owner] = await d.store.find<any>("users", { email });
    await d.store.insert("publishers", {
      id: `demo-${code}`,
      ownerId: owner.id,
      name,
      nameEn: "",
      country: "مصر",
      city: "القاهرة",
      about: "دار افتراضية لتجربة التطبيق.",
      specialties: [],
      phone: "0100000000",
      email,
      booths: [{ id: code, name: "الجناح الرئيسي", hall, code }],
      docs: [],
      status: "approved",
      reason: "",
      createdAt: d.now(),
    } as any);
    await d.store.insert("claims", { id: `${hall}:${code}`, publisherId: `demo-${code}` } as any);
    tokens.push(await login(email));
  }
  for (const [house, title, author, pages, category, language, price, about] of books)
    await call("POST", "/house/books", tokens[house], {
      title,
      author,
      pages,
      category,
      language,
      price,
      about: about ?? "",
    });

  await account("staff@demo.bookverse", "عامل الدار", {
    role: "publisher_staff",
    publisherId: "demo-B14",
    permissions: ["orders", "availability"],
    boothId: "B14",
  });
  const reader = await login("reader@demo.bookverse");
  const author = await login("author@demo.bookverse");
  const catalogue = (await call("GET", "/books", "")) as { id: string; title: string }[];
  const id = (title: string) => catalogue.find((b) => b.title === title)!.id;
  for (const title of ["عن الحرية والاختيار", "ما قبل السؤال", "مدخل قصير إلى المنطق"])
    await call("PUT", `/wishlist/${id(title)}`, reader);
  await call("PUT", `/shelves/${id("ما قبل السؤال")}`, reader, { shelf: "reading", page: 45 });
  await call("PUT", `/shelves/${id("موجز تاريخ القاهرة")}`, reader, { shelf: "done", rating: 5 });
  await call("POST", "/posts", author, {
    text: "حفل توقيع «ليل القاهرة الطويل» في دار حروف. أشوفكم هناك.",
    bookId: id("ليل القاهرة الطويل"),
  });
  await call("POST", "/posts", author, {
    text: "خلّصت «ما قبل السؤال» في قعدة واحدة. قصير وبيفتح أسئلة كتير.",
    bookId: id("ما قبل السؤال"),
  });
  await call("POST", "/circles", reader, { name: "حلقة الفلسفة الهادئة", about: "كتاب قصير كل أسبوعين." });
  await call("POST", "/house/events", tokens[0], {
    title: "ندوة القراءة البطيئة",
    speaker: "منى عبد الحميد",
    hall: "1",
    date: "2027-01-23",
    time: "17:00",
  });
  const queue = await call("GET", "/admin/queue", admin);
  await call("POST", `/admin/events/${queue.events[0].id}`, admin, { approve: true });
}
