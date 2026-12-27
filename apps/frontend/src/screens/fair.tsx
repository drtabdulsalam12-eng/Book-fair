import { useEffect, useMemo, useState } from "react";
import { distance } from "../../../backend/src/core/map";
import type { Hall } from "../../../backend/src/core/types";
import { api } from "../lib/api";
import { defaultAccess, go, useAction, useApp, useData, useStored, type BookView, type Spot } from "../lib/app";
import {
  categoryName,
  categoryOptions,
  hallName,
  lang,
  languageName,
  languageOptions,
  num,
  switchLang,
  tr,
} from "../lib/i18n";
import { HallMap, meters } from "../ui/hallmap";
import { Icon } from "../ui/icons";
import { Back, BookRow, Cover, Empty, Plate, Problem, Score, Select, Sheet, Skeleton, Title } from "../ui/kit";

export function Heart({ bookId }: { bookId: string }) {
  const { me } = useApp();
  return me ? <HeartButton bookId={bookId} /> : null;
}
function HeartButton({ bookId }: { bookId: string }) {
  const { me } = useApp();
  const { data } = useData<{ bookId: string }[]>(me ? "/wishlist" : null);
  const { busy, run } = useAction();
  const on = Boolean(data?.some((w) => w.bookId === bookId));
  return (
    <button
      className="iconbtn"
      disabled={busy}
      aria-pressed={on}
      aria-label={on ? tr("إزالة من الأمنيات", "Remove from wishlist") : tr("أضف للأمنيات", "Add to wishlist")}
      onClick={() =>
        me
          ? run(
              () => api(on ? "DELETE" : "PUT", `/wishlist/${bookId}`),
              on ? undefined : tr("اتضاف لأمنياتك.", "Added to your wishlist."),
            )
          : go("/login")
      }
    >
      <Icon name="heart" filled={on} />
    </button>
  );
}

export function TopBar() {
  const { me } = useApp();
  const { data } = useData<{ read: boolean }[]>(me ? "/notifications" : null);
  const unread = data?.filter((n) => !n.read).length ?? 0;
  return (
    <header className="topbar">
      <a className="brand" href="#/">
        BOOKVERSE
      </a>
      {me ? (
        <>
      <a className="iconbtn" href="#/wishlist" aria-label={tr("أمنياتي", "Wishlist")}>
        <Icon name="heart" />
      </a>
      <a
        className="iconbtn"
        href="#/notifications"
        aria-label={tr("الإشعارات", "Notifications") + (unread ? ` (${unread})` : "")}
      >
        <Icon name="bell" />
        {unread > 0 && <span className="badge">{num(unread)}</span>}
      </a>
        </>
      ) : (
        <a className="link" href="#/login">
          {tr("تسجيل الدخول", "Sign in")}
        </a>
      )}
      <button className="iconbtn lang" onClick={switchLang} aria-label={tr("English", "العربية")}>
        {lang === "ar" ? "EN" : "ع"}
      </button>
    </header>
  );
}

const PAGE_RANGES: [string, string, string][] = [
  ["0-100", "لحد ١٠٠ صفحة", "Up to 100 pages"],
  ["100-250", "١٠٠ إلى ٢٥٠", "100 to 250"],
  ["250-", "أكتر من ٢٥٠", "Over 250"],
];

const CategorySelect = ({ value, onChange }: { value: string; onChange(v: string): void }) => (
  <Select
    label={tr("التصنيف", "Category")}
    value={value}
    onChange={onChange}
    options={categoryOptions()}
    empty={tr("كل التصنيفات", "All categories")}
  />
);

export function Home() {
  const { me } = useApp();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"" | "category" | "pages" | "language">("");
  const books = useData<BookView[]>("/books");
  const options =
    filter === "category"
      ? categoryOptions()
      : filter === "language"
        ? languageOptions()
        : PAGE_RANGES.map(([v, a, e]) => [v, tr(a, e)] as [string, string]);
  const link = (value: string) => {
    const [min, max] = value.split("-");
    return filter === "pages"
      ? `#/search?minPages=${min === "0" ? "" : min}&maxPages=${max}`
      : `#/search?${filter}=${value}`;
  };
  return (
    <>
      <TopBar />
      <main className="wide">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`);
          }}
        >
          <div className="search">
            <Icon name="search" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tr("اسم الكتاب أو المؤلف", "Book title or author")}
              aria-label={tr("ابحث", "Search")}
            />
          </div>
        </form>
        <CategorySelect value="" onChange={(v) => v && go(`/search?category=${v}`)} />
        <div className="chips">
          {(
            [
              ["pages", tr("عدد الصفحات", "Pages")],
              ["language", tr("اللغة", "Language")],
            ] as const
          ).map(([id, text]) => (
            <button
              key={id}
              className="chip"
              aria-pressed={filter === id}
              onClick={() => setFilter(filter === id ? "" : id)}
            >
              {text}
            </button>
          ))}
        </div>
        {filter && (
          <div className="chips box">
            {options.map(([v, text]) => (
              <a key={v} className="chip" href={link(v)}>
                {text}
              </a>
            ))}
          </div>
        )}

        <h2>{tr("وصل حديثاً", "New arrivals")}</h2>
        {books.loading ? (
          <Skeleton />
        ) : books.error ? (
          <Problem message={books.error} />
        ) : books.data?.length ? (
          <div className="shelfgrid">
            {books.data.slice(0, 24).map((b) => (
              <article key={b.id}>
                <a href={`#/book/${b.id}`}>
                  <Cover book={b} />
                  <b className="book-title">{b.title}</b>
                  <span>{b.author}</span>
                  <Score book={b} />
                </a>
                <Heart bookId={b.id} />
              </article>
            ))}
          </div>
        ) : (
          <p className="muted">{tr("لسه مفيش كتب.", "No books yet.")}</p>
        )}

        {me && (
        <div className="actions">
          <a className="btn ghost" href="#/map">
            {tr("الخريطة", "Map")}
          </a>
          <a className="btn ghost" href="#/events">
            {tr("الفعاليات", "Events")}
          </a>
          <a className="btn ghost" href="#/tickets">
            {tr("تذاكري", "My tickets")}
          </a>
          <a className="btn ghost" href="#/scan">
            {tr("امسح غلاف", "Scan a cover")}
          </a>
        </div>
        )}
        <p className="center">
          <small>
            {tr(
              "معرض القاهرة الدولي للكتاب، الدورة ٥٨: من ٢٠ يناير إلى ٢ فبراير ٢٠٢٧، مركز مصر للمعارض الدولية. تطبيق مستقل غير رسمي.",
              "58th Cairo International Book Fair: 20 January to 2 February 2027, Egypt International Exhibition Center. Independent, unofficial app.",
            )}
          </small>
        </p>
      </main>
    </>
  );
}

export function SearchScreen({ query, spot }: { query: URLSearchParams; spot: Spot }) {
  const { me } = useApp();
  const [q, setQ] = useState(query.get("q") ?? "");
  useEffect(() => setQ(query.get("q") ?? ""), [query.get("q")]);
  const results = useData<BookView[]>(`/books?${query}`);
  const { data: halls } = useData<Hall[]>("/halls");
  const [nearest, setNearest] = useState(false);
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value);
    else next.delete(key);
    go(`/search?${next}`);
  };
  const away = (b: BookView) =>
    Math.min(...(b.publisher?.booths.map((x) => distance(halls ?? [], spot, x)) ?? [Infinity]));
  const list = nearest ? [...(results.data ?? [])].sort((a, b) => away(a) - away(b)) : results.data;
  const chips = [
    query.get("category") && ["category", categoryName(query.get("category")!)],
    query.get("language") && ["language", languageName(query.get("language")!)],
    query.get("minPages") && [
      "minPages",
      tr(`من ${num(Number(query.get("minPages")))} صفحة`, `from ${query.get("minPages")} pages`),
    ],
    query.get("maxPages") && [
      "maxPages",
      tr(`لحد ${num(Number(query.get("maxPages")))} صفحة`, `up to ${query.get("maxPages")} pages`),
    ],
  ].filter(Boolean) as [string, string][];
  return (
    <main>
      <Back
        title={
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              set("q", q.trim());
            }}
          >
            <div className="search">
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label={tr("ابحث", "Search")}
                placeholder={tr("ابحث", "Search")}
              />
              <button className="iconbtn" aria-label={tr("ابحث", "Search")}>
                <Icon name="search" />
              </button>
            </div>
          </form>
        }
      />
      <CategorySelect value={query.get("category") ?? ""} onChange={(v) => set("category", v)} />
      <div className="chips">
        {chips.map(([key, text]) => (
          <button key={key} className="chip" onClick={() => set(key, "")}>
            {text} ×
          </button>
        ))}
      </div>
      {results.loading ? (
        <>
          <p className="muted">{tr("بنجيب الكتب من المعرض…", "Looking through the fair…")}</p>
          <Skeleton />
        </>
      ) : results.error ? (
        <Problem message={results.error} />
      ) : !list?.length ? (
        <Empty
          title={tr("مفيش كتب بالمواصفات دي", "No books match")}
          note={tr("جرّب تغيّر البحث أو تشيل فلتر.", "Change the search or remove a filter.")}
        >
          {me && (
            <a className="btn" href="#/assistant">
              {tr("اسأل المساعد", "Ask the assistant")}
            </a>
          )}
        </Empty>
      ) : (
        <>
          <div className="line">
            <span>
              <h2>
                {num(list.length)} {tr("كتب", "books")}
              </h2>
            </span>
            <button className="link" aria-pressed={nearest} onClick={() => setNearest(!nearest)}>
              {nearest ? tr("الأحدث أولاً", "Newest first") : tr("الأقرب أولاً", "Nearest first")}
            </button>
          </div>
          {list.map((b) => (
            <BookRow key={b.id} book={b} action={<Heart bookId={b.id} />} />
          ))}
          {me && (
            <a className="btn ghost" href="#/assistant">
              {tr("مش لاقي الكتاب؟ اسأل المساعد", "Not found? Ask the assistant")}
            </a>
          )}
        </>
      )}
    </main>
  );
}

export function BookScreen({ id, spot }: { id: string; spot: Spot }) {
  const { me } = useApp();
  const { data: book, error } = useData<BookView>(`/books/${id}`);
  const { data: halls } = useData<Hall[]>("/halls");
  const [qty, setQty] = useState(0);
  const [shelf, setShelf] = useState(false);
  const { busy, run } = useAction();
  if (error)
    return (
      <main>
        <Back />
        <Problem message={error} />
      </main>
    );
  if (!book)
    return (
      <main>
        <Back />
        <Skeleton />
      </main>
    );
  const at = book.publisher?.booths[0];
  const reader = me?.role === "reader";
  return (
    <>
      <Back />
      <main>
        <div className="box flex" style={{ border: 0, background: "none", padding: 0 }}>
          <Cover book={book} />
          <div className="grow">
            <h1 className="book-title big">{book.title}</h1>
            <p>{book.author}</p>
            {me ? <a href={`#/publisher/${book.publisherId}`}>{book.publisher?.name}</a> : <span>{book.publisher?.name}</span>}
            <p>
              <Score book={book} />
            </p>
          </div>
        </div>
        <dl className="facts">
          <div>
            <dt>{tr("الصفحات", "Pages")}</dt>
            <dd>{num(book.pages)}</dd>
          </div>
          <div>
            <dt>{tr("اللغة", "Language")}</dt>
            <dd>{languageName(book.language)}</dd>
          </div>
          <div>
            <dt>{tr("التصنيف", "Category")}</dt>
            <dd>{categoryName(book.category)}</dd>
          </div>
          <div>
            <dt>{tr("مترجم", "Translated")}</dt>
            <dd>{book.translated ? book.translator : tr("لا", "No")}</dd>
          </div>
          {book.price > 0 && (
            <div>
              <dt>{tr("السعر", "Price")}</dt>
              <dd>
                {num(book.price)} {tr("ج.م", "EGP")}
                {book.discount > 0 && <em> −{num(book.discount)}٪</em>}
              </dd>
            </div>
          )}
          <div>
            <dt>{tr("التوفر", "Availability")}</dt>
            <dd className={book.available ? "ok" : "bad"}>
              {book.available ? tr("متوفر", "Available") : tr("غير متوفر", "Not available")}
            </dd>
          </div>
        </dl>
        {book.about && (
          <>
            <h2>{tr("نبذة", "About")}</h2>
            <p>{book.about}</p>
          </>
        )}
        {at && (
          <div className="box flex">
            <Plate hall={at.hall} code={at.code} />
            <div className="grow">
              <b>
                {hallName(at.hall)}، {tr("جناح", "booth")} {at.code}
              </b>
              <br />
              <small>{halls && meters(halls, spot, at)}</small>
            </div>
          </div>
        )}
        {!me && (
          <a className="btn ghost" href="#/login">
            {tr("سجّل الدخول علشان تحجز", "Sign in to reserve")}
          </a>
        )}
        {me && book.hasPdf && (
          <a className="btn ghost" href={`#/read/${book.id}`}>
            {tr("اقرأ داخل التطبيق", "Read in the app")}
          </a>
        )}
        {reader && (
          <button className="btn ghost" onClick={() => setShelf(true)}>
            {tr("أضف إلى رفوفي", "Add to my shelves")}
          </button>
        )}
        {book.available && reader && (
          <button className="btn ghost" onClick={() => setQty(1)}>
            {tr("احجز الكتاب", "Reserve")}
          </button>
        )}
        {at && (
          <a className="btn" href={`#/map?hall=${at.hall}&to=${at.code}`}>
            {tr("وصّلني للجناح", "Take me to the booth")}
          </a>
        )}
        <div className="center">
          <Heart bookId={book.id} />
        </div>
      </main>
      {shelf && (
        <Sheet title={tr("على أي رف؟", "Which shelf?")} onClose={() => setShelf(false)}>
          {(
            [
              ["want", tr("أريد قراءته", "Want to read")],
              ["reading", tr("أقرأ الآن", "Reading")],
              ["done", tr("انتهيت منه", "Finished")],
            ] as const
          ).map(([value, text]) => (
            <button
              key={value}
              className="btn ghost"
              disabled={busy}
              onClick={() =>
                run(
                  async () => {
                    await api("PUT", `/shelves/${book.id}`, { shelf: value });
                    setShelf(false);
                  },
                  tr("اتضاف لرفوفك.", "Added to your shelves."),
                )
              }
            >
              {text}
            </button>
          ))}
        </Sheet>
      )}
      {qty > 0 && (
        <Sheet title={tr("احجز الكتاب", "Reserve")} onClose={() => setQty(0)}>
          <div className="line">
            <span>
              <b className="book-title">{book.title}</b>
              <small>{book.publisher?.name}</small>
            </span>
            <span className="actions">
              <button className="btn ghost small" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="-">
                −
              </button>
              <b>{num(qty)}</b>
              <button className="btn ghost small" onClick={() => setQty(Math.min(10, qty + 1))} aria-label="+">
                +
              </button>
            </span>
          </div>
          <p className="box">
            {tr(
              "مفيش دفع في التطبيق، هتدفع للدار عند الاستلام.",
              "No payment in the app. Pay at the booth when you collect.",
            )}
          </p>
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api("PUT", `/cart/${book.id}`, { qty });
                setQty(0);
                go("/cart");
              })
            }
          >
            {tr("أضف للسلة وكمّل", "Add to cart and continue")}
          </button>
        </Sheet>
      )}
    </>
  );
}

function speak(text: string) {
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === "ar" ? "ar-EG" : "en-GB";
  speechSynthesis.speak(utterance);
}

export function MapScreen({ query }: { query: URLSearchParams }) {
  const { me } = useApp();
  const { data: halls } = useData<Hall[]>("/halls");
  const { data: publishers } = useData<any[]>("/publishers");
  const { data: wishes } = useData<{ book: BookView }[]>(me ? "/wishlist" : null);
  const [spot, setSpot] = useStored<Spot>("bv.spot", null);
  const [access] = useStored("bv.access", defaultAccess);
  const [hallId, setHallId] = useState(query.get("hall") ?? spot?.hall ?? "1");
  const [to, setTo] = useState(query.get("to") ?? "");
  const [three, setThree] = useState(false);
  const { run } = useAction();
  const { toast } = useApp();
  const hall = halls?.find((h) => h.id === hallId) ?? halls?.[0];
  if (!hall || !halls)
    return (
      <main>
        <Skeleton />
      </main>
    );
  const owner = (code: string) =>
    publishers?.find((p) => p.booths.some((b: any) => b.hall === hall.id && b.code === code));
  const wished = (wishes ?? []).flatMap(
    (w) => w.book.publisher?.booths.filter((b) => b.hall === hall.id).map((b) => b.code) ?? [],
  );
  const target = hall.booths.find((b) => b.code === to);
  const steps = target
    ? [
        spot?.hall === hall.id
          ? tr(`من مكانك عند جناح ${spot.code}، اخرج للممر.`, `From booth ${spot.code}, step into the aisle.`)
          : tr(`ادخل ${hallName(hall.id)} من المدخل.`, `Enter ${hallName(hall.id)}.`),
        tr("امشِ في الممر الجانبي لحد الصف المطلوب.", "Follow the side aisle to the row."),
        tr(
          `جناح ${to}: ${meters(halls, spot, { hall: hall.id, code: to })}.`,
          `Booth ${to}: ${meters(halls, spot, { hall: hall.id, code: to })}.`,
        ),
      ]
    : [];
  const arrive = () => {
    const next = { hall: hall.id, code: to };
    setSpot(next);
    if (me)
      void run(async () => {
        const found = await api<{ books: string[] }>("POST", "/here", next);
        if (found.books.length) {
          if (access.vibrate) navigator.vibrate?.(300);
          toast(tr(`من أمنياتك هنا: ${found.books.join("، ")}`, `From your wishlist: ${found.books.join(", ")}`));
          if (typeof Notification !== "undefined" && Notification.permission === "granted")
            new Notification("BOOKVERSE", { body: found.books.join("، ") });
        }
      });
  };
  return (
    <main>
      <Back
        title={tr("الخريطة", "Map")}
        aside={
          <span className="segmented">
            <button aria-pressed={!three} onClick={() => setThree(false)}>
              2D
            </button>
            <button aria-pressed={three} onClick={() => setThree(true)}>
              3D
            </button>
          </span>
        }
      />
      <div className="chips">
        {halls.map((h) => (
          <button
            key={h.id}
            className="chip"
            aria-pressed={h.id === hall.id}
            onClick={() => {
              setHallId(h.id);
              setTo("");
            }}
          >
            {hallName(h.id)}
          </button>
        ))}
      </div>
      <HallMap hall={hall} from={spot} to={to} wished={wished} three={three} onPick={setTo} />
      <p>
        <small>
          {three ? tr("اسحب لتدوير العرض. ", "Drag to rotate. ") : ""}
          {tr(
            "الوردي فيه كتب من أمنياتك. التخطيط تقريبي وليس خريطة المنظمين الرسمية.",
            "Pink booths have wishlist books. This layout is approximate, not the organisers' plan.",
          )}
        </small>
      </p>
      {!target ? (
        <p>{tr("اضغط على جناح لتعرف صاحبه والطريق إليه.", "Tap a booth to see who is there and how to reach it.")}</p>
      ) : (
        <>
          <div className="box flex">
            <Plate hall={hall.id} code={to} />
            <div className="grow">
              <h3>{owner(to)?.name ?? tr("جناح بدون دار مسجلة", "No registered publisher")}</h3>
              <small>{meters(halls, spot, { hall: hall.id, code: to })}</small>
            </div>
            {owner(to) && (
              <a className="btn ghost small" href={me ? `#/publisher/${owner(to).id}` : `#/search?publisherId=${owner(to).id}`}>
                {tr("الكتب", "Books")}
              </a>
            )}
          </div>
          <ol className="steps-list">
            {steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          {access.stepFree && (
            <p className="muted">
              {tr(
                "أماكن المنحدرات والمصاعد غير متوفرة من المنظمين حتى الآن، لذلك المسار لا يضمن خلوّه من السلالم.",
                "The organisers have not published ramp or lift locations, so this route cannot promise to be step-free.",
              )}
            </p>
          )}
          <button className="btn" onClick={arrive}>
            {tr("وصلت: أنا عند هذا الجناح", "I am at this booth")}
          </button>
          {"speechSynthesis" in window && (
            <button className="btn ghost" onClick={() => speak(steps.join(" "))}>
              <Icon name="sound" /> {tr("اسمع الإرشاد", "Read directions aloud")}
            </button>
          )}
        </>
      )}
      <a className="link" href="#/search">
        {tr("دوّر على كتاب", "Find a book")}
      </a>
    </main>
  );
}

export function PublisherScreen({ id }: { id: string }) {
  const { me } = useApp();
  const { data: p, error } = useData(`/publishers/${id}`);
  const [by, setBy] = useState<"category" | "author">("category");
  const { busy, run } = useAction();
  if (error)
    return (
      <main>
        <Back />
        <Problem message={error} />
      </main>
    );
  if (!p)
    return (
      <main>
        <Back />
        <Skeleton />
      </main>
    );
  const groups = new Map<string, BookView[]>();
  for (const book of p.books as BookView[]) {
    const key = by === "category" ? categoryName(book.category) : book.author;
    groups.set(key, [...(groups.get(key) ?? []), book]);
  }
  return (
    <main>
      <Back />
      <Title note={[p.city, p.country].filter(Boolean).join("، ")}>{p.name}</Title>
      <p>{p.about}</p>
      {p.ratings > 0 && (
        <p>
          ★ {num(Math.round(p.rating * 10) / 10)}{" "}
          <small>
            ({num(p.ratings)} {tr("تقييم", "ratings")})
          </small>
        </p>
      )}
      {p.booths.map((b: any) => (
        <a key={b.id} className="box flex" href={`#/map?hall=${b.hall}&to=${b.code}`}>
          <Plate hall={b.hall} code={b.code} />
          <span className="grow">
            {b.name}
            <br />
            <small>{hallName(b.hall)}</small>
          </span>
        </a>
      ))}
      <button
        className="btn"
        disabled={busy}
        onClick={() => (me ? run(() => api("PUT", `/follow/${p.id}`)) : go("/login"))}
      >
        {p.following ? tr("متابَعة", "Following") : tr("متابعة", "Follow")}، {num(p.followers)}
      </button>
      <div className="chips">
        <button className="chip" aria-pressed={by === "category"} onClick={() => setBy("category")}>
          {tr("حسب التصنيف", "By category")}
        </button>
        <button className="chip" aria-pressed={by === "author"} onClick={() => setBy("author")}>
          {tr("حسب الكاتب", "By author")}
        </button>
      </div>
      {!p.books.length && <p className="muted">{tr("لسه مفيش كتب.", "No books yet.")}</p>}
      {[...groups].map(([name, books]) => (
        <section key={name}>
          <h2>
            {name} <small>({num(books.length)})</small>
          </h2>
          {books.map((b) => (
            <BookRow key={b.id} book={b} action={<Heart bookId={b.id} />} />
          ))}
        </section>
      ))}
    </main>
  );
}
