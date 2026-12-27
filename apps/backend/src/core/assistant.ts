// A rule-based chat assistant. It runs on our own code with no outside service, and it can only
// mention books that exist in the fair catalogue.
import { z } from "zod";
import { input, me, optional, route, text, type Ctx } from "./http.js";
import { searchBooks, type Search } from "./catalog.js";
import { CATEGORIES, LANGUAGES, type Book } from "./types.js";
import { normalize, similar, words } from "./util.js";

type View = Awaited<ReturnType<typeof searchBooks>>[number];
type Filters = Search & { translated?: boolean; maxPrice?: number };
type Say = { ar: string; en: string };
type Chip = { ar: string; en: string };

const set = (list: string) => new Set(list.split(" ").map(normalize));
const STOP = set(
  "عايز عاوز عايزه عاوزه اريد ابغي محتاج محتاجه نفسي كتاب كتب كتابا حاجه حاجات عن في من الي علي مع لو سمحت ممكن يا انا انت انتي هو هي دي ده دول اللي الي ايه ازاي رشحلي رشح رشحي لي ليا هاتلي هات وريني ورينا دور دورلي ابحث عندك عندكم فيه فين كويس كويسه حلو حلوه جميل شويه بس كمان طب طيب اقرا قرايه للقرايه صفحه صفحات اقل اكتر اكثر تحت فوق جنيه سعر بكام ارخص اقصر اطول قصير طويل صغير كبير مترجم مترجمه غير غيرهم غيره غيرها تاني المزيد others more مش بالعربي عربي انجليزي بالانجليزي فرنسي بالفرنسي the a an about books book i want need in of for me show find some any please is are do you have",
);

export function parseQuestion(question: string): Filters {
  let q = normalize(question);
  const s: Filters = {};
  const price = q.match(/(?:اقل من|تحت|ارخص من|under|cheaper than|لحد)\s*(\d+)\s*(?:جنيه|ج\b|egp|pounds?)/);
  if (price) {
    s.maxPrice = Number(price[1]);
    q = q.replace(price[0], " ");
  }
  const range = q.match(/(\d+)\s*(?:ل|الي|-|لحد|و|to)\s*ـ?\s*(\d+)/);
  const below = q.match(/(?:اقل من|تحت|under)\s*(\d+)/);
  const above = q.match(/(?:اكتر من|اكثر من|فوق|over)\s*(\d+)/);
  if (range) [s.minPages, s.maxPages] = [Number(range[1]), Number(range[2])];
  if (below) s.maxPages = Number(below[1]);
  if (above) s.minPages = Number(above[1]);
  if (!range && !below && !above) {
    if (/(^| )(قصير|قصيره|صغير|صغيره|خفيف|خفيفه|short)( |$)/.test(q)) s.maxPages = 150;
    if (/(^| )(طويل|طويله|كبير|كبيره|long)( |$)/.test(q)) s.minPages = 300;
  }
  for (const [id, ar, en] of CATEGORIES)
    for (const name of [
      ar,
      en,
      ...(id === "novel" ? ["روايات", "روايه", "قصه", "قصص"] : []),
      ...(id === "psychology" ? ["علم نفس", "علم النفس", "نفسيه", "تنميه"] : []),
      ...(id === "children" ? ["اطفال", "للاطفال", "لابني", "لبنتي"] : []),
      ...(id === "history" ? ["تاريخي", "تاريخيه"] : []),
      ...(id === "philosophy" ? ["فلسفي", "فلسفيه"] : []),
      ...(id === "poetry" ? ["اشعار", "قصايد"] : []),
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
  if (/(غير|مش) مترجم|not translated/.test(q)) s.translated = false;
  else if (/مترجم|translated/.test(q)) s.translated = true;
  const rest = words(q)
    .map((w) => w.replace(/^(وال|بال|ال)(?=\S{3,})/, ""))
    .filter((w) => w.length > 2 && !/^\d+$/.test(w) && !STOP.has(w) && !STOP.has(`ال${w}`));
  if (rest.length) s.q = rest.join(" ");
  return s;
}

const fits = (b: View, f: Filters) =>
  (f.translated === undefined || b.translated === f.translated) &&
  (!f.maxPrice || (b.price > 0 && b.price <= f.maxPrice));

/** Exact match first. If typed words find nothing, books that share most of them, spelling slips allowed. */
async function find(c: Ctx, f: Filters) {
  const exact = (await searchBooks(c, f)).filter((b) => fits(b, f));
  if (exact.length || !f.q) return exact;
  const wanted = words(f.q);
  const scored = (await searchBooks(c, { ...f, q: undefined }))
    .filter((b) => fits(b, f))
    .map((b) => {
      const known = words(normalize(`${b.title} ${b.author} ${b.about} ${b.publisher?.name ?? ""}`));
      return { b, score: wanted.filter((w) => known.some((k) => similar(w, k))).length / wanted.length };
    })
    .filter((x) => x.score >= 0.5)
    .sort((a, b) => b.score - a.score);
  return scored.map((x) => x.b);
}

const PAGE = 3;
const context = z
  .object({
    filters: z
      .object({
        q: z.string().max(200),
        category: z.string().max(30),
        language: z.string().max(10),
        minPages: z.number().int().min(0),
        maxPages: z.number().int().min(0),
        maxPrice: z.number().min(0),
        translated: z.boolean(),
      })
      .partial()
      .default({}),
    bookIds: z.array(z.string().max(40)).max(PAGE).default([]),
    offset: z.number().int().min(0).max(1000).default(0),
  })
  .default({ filters: {}, bookIds: [], offset: 0 });

const chip = (ar: string, en: string): Chip => ({ ar, en });
const START = [chip("رشحلي رواية", "Recommend a novel"), chip("كتب أقل من ١٠٠ صفحة", "Books under 100 pages"), chip("كتب فلسفة", "Philosophy books")];
const AFTER = [chip("هو فين؟", "Where is it?"), chip("بكام؟", "How much?"), chip("حاجة أقصر", "Something shorter"), chip("غيرهم", "Others")];

function label(f: Filters): Say {
  const category = CATEGORIES.find((x) => x[0] === f.category);
  const language = LANGUAGES.find((x) => x[0] === f.language);
  return {
    ar: [category && `في ${category[1]}`, language && `باللغة ${language[1] === "عربي" ? "العربية" : language[1]}`, f.maxPages && `لحد ${f.maxPages} صفحة`, f.maxPrice && `لحد ${f.maxPrice} جنيه`]
      .filter(Boolean)
      .join("، "),
    en: [category && `in ${category[2]}`, language && `in ${language[2]}`, f.maxPages && `up to ${f.maxPages} pages`, f.maxPrice && `up to ${f.maxPrice} EGP`]
      .filter(Boolean)
      .join(", "),
  };
}
const pick = <T>(list: T[], seed: string) => list[[...seed].reduce((n, ch) => n + ch.charCodeAt(0), 0) % list.length];

route("POST", "/assistant", "user", async (c) => {
  const user = me(c);
  const data = input(c, z.object({ message: text(300), context }));
  const said = data.message;
  const q = ` ${words(normalize(said)).join(" ")} `;
  const has = (pattern: RegExp) => pattern.test(q);
  let { filters, bookIds, offset } = data.context as { filters: Filters; bookIds: string[]; offset: number };
  const answer = (reply: Say, books: View[] = [], chips: Chip[] = [], keep = books) => ({
    reply,
    books,
    chips,
    context: { filters, bookIds: keep.length ? keep.map((b) => b.id) : bookIds, offset },
  });

  if (has(/انتحر|انتحار|اموت نفسي|عايز اموت|عاوز اموت|نفسي اموت|اذي نفسي|suicide|kill myself|want to die/))
    return answer({
      ar: "أنا آسف إنك حاسس كده، وكلامك مهم. أنا مساعد كتب ومش هقدر أساعدك في ده زي ما تستاهل. كلّم دلوقتي حد تثق فيه وخليه يبقى معاك، ولو حاسس إنك في خطر اتصل بالإسعاف على ١٢٣.",
      en: "I am sorry you feel this way, and it matters. I am a book assistant and cannot help with this the way you deserve. Please reach someone you trust now, and if you are in danger call emergency services (123 in Egypt).",
    });

  const all = await searchBooks(c, {});
  const named = all.find((b) => q.includes(` ${words(normalize(b.title)).join(" ")} `));
  const shown = bookIds.map((id) => all.find((b) => b.id === id)).filter((b): b is View => Boolean(b));
  const ordinal = has(/ (التاني|الثاني|second) /) ? 1 : has(/ (التالت|الثالث|third) /) ? 2 : 0;
  const target = named ?? shown[ordinal];

  const where = has(/ (فين|مكانه|مكانها|مكان|جناحه|جناح|اوصله|اوصلها|where) /);
  const cost = has(/ (بكام|سعره|سعرها|السعر|تمنه|price|much) /);
  const length = has(/ كام صفحه| عدد صفحات| how long | how many pages /);
  const writer = has(/ مين (الكاتب|المؤلف|كاتبه|اللي كتب)| who wrote | author /);
  const story = has(/ (عن ايه|بيتكلم|نبذه|قصته|قصتها) | what is it about /);
  if (where || cost || length || writer || story) {
    if (target) {
      const booth = target.publisher?.booths[0];
      const parts: Say[] = [];
      if (where)
        parts.push(
          booth
            ? { ar: `«${target.title}» عند ${target.publisher!.name}، صالة ${booth.hall} جناح ${booth.code}. افتح الكتاب ودوس على الخريطة وأنا أوريك الطريق.`, en: `"${target.title}" is at ${target.publisher!.name}, hall ${booth.hall}, booth ${booth.code}.` }
            : { ar: "لسه مفيش جناح متسجل للدار دي.", en: "That publisher has no booth listed yet." },
        );
      if (cost)
        parts.push(
          target.price
            ? { ar: `سعر «${target.title}» ${Math.round(target.price * (100 - target.discount)) / 100} جنيه${target.discount ? ` بعد خصم ${target.discount}٪` : ""}، والدفع في الجناح.`, en: `"${target.title}" costs ${Math.round(target.price * (100 - target.discount)) / 100} EGP, paid at the booth.` }
            : { ar: "الدار ما كتبتش السعر.", en: "The publisher did not list a price." },
        );
      if (length) parts.push({ ar: `«${target.title}» ${target.pages} صفحة.`, en: `"${target.title}" has ${target.pages} pages.` });
      if (writer) parts.push({ ar: `«${target.title}» تأليف ${target.author}${target.translator ? `، وترجمة ${target.translator}` : ""}.`, en: `"${target.title}" is by ${target.author}.` });
      if (story)
        parts.push(
          target.about
            ? { ar: `الدار بتقول عنه: ${target.about}`, en: `The publisher says: ${target.about}` }
            : { ar: "الدار ما كتبتش نبذة عنه، فمش هألّف من عندي.", en: "There is no description, and I will not make one up." },
        );
      return answer({ ar: parts.map((p) => p.ar).join(" "), en: parts.map((p) => p.en).join(" ") }, [target], AFTER.filter((x) => x.ar !== "غيرهم"));
    }
    if (!parseQuestion(said).q)
      return answer({ ar: "تقصد أنهي كتاب؟ اكتبلي اسمه.", en: "Which book do you mean? Tell me its title." });
  }

  const team = user.role === "publisher_owner" || user.permissions.includes("stats");
  if (user.publisherId && team && has(/ (اكتر|اكثر) .*(بحث|مبيعا|مطلوب)| كتبي | احصائيات | my books /)) {
    const searched = new Map<string, number>();
    for (const e of await c.store.find<{ id: string; type: string; bookId: string }>("events", { publisherId: user.publisherId }))
      if (e.type === "search") searched.set(e.bookId, (searched.get(e.bookId) ?? 0) + 1);
    const top = [...searched].sort((a, b) => b[1] - a[1]).flatMap(([id]) => all.find((b) => b.id === id) ?? []).slice(0, PAGE);
    return answer(
      top.length ? { ar: "دي أكتر كتب دارك ظهرت في بحث الزوار:", en: "Your most searched books:" } : { ar: "لسه مفيش بيانات بحث كفاية.", en: "Not enough search data yet." },
      top,
    );
  }

  if (!named) {
    if (has(/^ (السلام عليكم.*|اهلا|اهلا بيك|هاي|هلو|مرحبا|صباح الخير|مساء الخير|ازيك|ازيك عامل ايه|عامل ايه|hi|hello|hey) $/)) {
      const first = user.name.split(" ")[0];
      return answer({ ar: has(/السلام/) ? `وعليكم السلام يا ${first}! نفسك تقرا إيه النهاردة؟` : `أهلاً يا ${first}! نفسك تقرا إيه النهاردة؟`, en: `Hello ${first}! What would you like to read today?` }, [], START);
    }
    if (has(/شكرا|تسلم|متشكر|ميرسي|thank/))
      return answer({ ar: pick(["العفو! لو عايز حاجة تانية أنا هنا.", "تحت أمرك. قراءة ممتعة!"], said), en: "You are welcome. Enjoy your reading!" });
    if (has(/^ (باي|مع السلامه|سلام|bye) $/)) return answer({ ar: "مع السلامة، واستمتع بالمعرض.", en: "Goodbye, enjoy the fair." });
    if (has(/انت مين|انتي مين|انت ايه|انت روبوت|انت انسان|who are you|are you (a )?(human|bot)/))
      return answer({ ar: "أنا مساعد BOOKVERSE الآلي، مش إنسان. أرشحلك كتب من دور المعرض، وأقولك سعرها ومكانها.", en: "I am the BOOKVERSE automated assistant, not a person. I suggest books from the fair and tell you where they are." }, [], START);
    if (has(/ (بتعمل ايه|تقدر تعمل ايه|ساعدني|مساعده|help) /))
      return answer({ ar: "قولي بالعامية عادي: «عايز رواية قصيرة»، «كتب تاريخ أقل من ٢٠٠ جنيه»، وبعدها اسألني «هو فين؟» أو «بكام؟».", en: "Just tell me: “a short novel”, “history under 200 pounds”, then ask “where is it?” or “how much?”." }, [], START);
  }

  const more = has(/ (كمان|غيرهم|غيره|غيرها|تاني|المزيد|more|others) /);
  const shorter = has(/ (اقصر|اصغر|shorter) /);
  const longer = has(/ (اطول|اكبر|longer) /);
  const cheaper = has(/ (ارخص|cheaper) /) && !/\d/.test(q);
  const asked = parseQuestion(said);
  const fresh = Object.keys(asked).filter((k) => k !== "q").length > 0;

  if ((shorter || longer || cheaper) && shown.length) {
    const limit = shorter ? Math.min(...shown.map((b) => b.pages)) - 1 : 0;
    filters = {
      ...filters,
      q: undefined,
      ...(shorter && { maxPages: limit, minPages: undefined }),
      ...(longer && { minPages: Math.max(...shown.map((b) => b.pages)) + 1, maxPages: undefined }),
      ...(cheaper && { maxPrice: Math.min(...shown.map((b) => b.price || Infinity)) - 1 }),
    };
    offset = 0;
  } else if (more && !fresh && !asked.q && shown.length) offset += PAGE;
  else {
    // "وبالإنجليزي؟" or "بس رواية" narrows the last request instead of starting over.
    const refine = has(/^ (و|بس |طب |طيب |and |but )/) && !(asked.q && !fresh);
    filters = refine ? { ...filters, ...asked, q: asked.q ?? filters.q } : asked;
    offset = 0;
  }
  if (named) return answer({ ar: `أيوه، «${named.title}» موجود. تأليف ${named.author}، ${named.pages} صفحة.`, en: `Yes, "${named.title}" by ${named.author}, ${named.pages} pages, is here.` }, [named], AFTER.filter((x) => x.ar !== "غيرهم"));

  const vague = !Object.values(filters).some((v) => v !== undefined && v !== "");
  const wantsPick = has(/ (رشحلي|رشح|رشحي|اقترح|محتار|محتاره|اي حاجه|اي كتاب|recommend|suggest|anything) /);
  if (vague && !wantsPick && !shown.length)
    return answer({ ar: "مش متأكد إني فهمتك. بتدور على نوع معين، ولا كاتب، ولا عدد صفحات؟", en: "I am not sure I understood. A category, an author, or a length?" }, [], START);

  let list = await find(c, filters);
  if (!list.length && filters.q && filters.category) list = await find(c, { ...filters, q: undefined });
  if (user.consents.recommend)
    list.sort((a, b) => Number(user.interests.includes(b.category)) - Number(user.interests.includes(a.category)));
  if (offset >= list.length && offset) {
    offset = 0;
    return answer({ ar: "دول كل اللي لقيتهم. تحب نغيّر التصنيف أو عدد الصفحات؟", en: "That is all I found. Shall we try another category or length?" }, [], START);
  }
  const books = list.slice(offset, offset + PAGE);
  const about = label(filters);
  if (!books.length)
    return answer({ ar: `دوّرت ${about.ar || "على ده"} ومفيش حاجة في كتب المعرض. جرّب توسّع الطلب شوية.`, en: `Nothing ${about.en || "like that"} at the fair. Try a wider request.` }, [], START, shown);
  const lead = offset
    ? { ar: "ودول كمان:", en: "Here are more:" }
    : vague
    ? { ar: "خد دول من أحدث ما نزل:", en: "Here are some of the newest:" }
    : pick(
        [
          { ar: `لقيتلك ${list.length} ${about.ar}. ${books.length === 1 ? "ده هو:" : "دول أقربهم لطلبك:"}`, en: `I found ${list.length} ${about.en}:` },
          { ar: `تمام، عندي ${list.length} ${about.ar}. بص على دول:`, en: `Sure, ${list.length} ${about.en}. Have a look:` },
        ],
        said,
      );
  return answer({ ar: lead.ar.replace(/ +([.:،])/g, "$1"), en: lead.en.replace(/ +([.:,])/g, "$1") }, books, AFTER);
});

/** The text read from a cover photo is matched against the catalogue. Nothing else is done with it. */
route("POST", "/assistant/cover", "user", async (c) => {
  const data = input(c, z.object({ text: optional(3000) }));
  const seen = words(normalize(data.text));
  const share = (value: string) => {
    const wanted = words(normalize(value)).filter((w) => w.length > 1);
    return wanted.length ? wanted.filter((w) => seen.some((s) => similar(w, s))).length / wanted.length : 0;
  };
  const books = (await searchBooks(c, {}))
    .map((b) => ({ b, title: share(b.title), author: share(b.author) }))
    .filter((x) => x.title >= 0.6 || (x.title >= 0.4 && x.author >= 0.5))
    .sort((a, b) => b.title + b.author - (a.title + a.author))
    .slice(0, 3)
    .map((x) => x.b);
  return { books };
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
