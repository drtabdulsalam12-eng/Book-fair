import { permissionNames } from "./auth";
import { useEffect, useMemo, useState } from "react";
import { distance } from "../../../backend/src/core/map";
import type { Hall } from "../../../backend/src/core/types";
import { api, setToken, upload } from "../lib/api";
import { defaultAccess, go, useAction, useApp, useData, useStored, type BookView, type Spot } from "../lib/app";
import { booth, categoryOptions, lang, num, switchLang, tr, when } from "../lib/i18n";
import { meters } from "../ui/hallmap";
import {
  Area,
  Back,
  BookRow,
  Chips,
  Cover,
  Empty,
  Field,
  Plate,
  Qr,
  Sheet,
  Skeleton,
  Stars,
  Tabs,
  Title,
  toggle,
  Toggle, Avatar } from "../ui/kit";
import { Heart } from "./fair";
import { PostCard } from "./community";

/** Wishlist grouped by publisher, nearest first from where the visitor stands. */
export function WishlistGroups({ spot }: { spot: Spot }) {
  const { data } = useData<{ bookId: string; book: BookView }[]>("/wishlist");
  const { data: halls } = useData<Hall[]>("/halls");
  const groups = useMemo(() => {
    const map = new Map<string, { name: string; at?: { hall: string; code: string }; books: BookView[] }>();
    for (const { book } of data ?? []) {
      const booths = [...(book.publisher?.booths ?? [])].sort(
        (a, b) => distance(halls ?? [], spot, a) - distance(halls ?? [], spot, b),
      );
      const group = map.get(book.publisherId) ?? { name: book.publisher?.name ?? "", at: booths[0], books: [] };
      group.books.push(book);
      map.set(book.publisherId, group);
    }
    const away = (g: { at?: { hall: string; code: string } }) => (g.at ? distance(halls ?? [], spot, g.at) : Infinity);
    return [...map.values()].sort((a, b) => away(a) - away(b));
  }, [data, halls, spot]);
  if (!data) return <Skeleton />;
  if (!data.length)
    return (
      <Empty
        title={tr("قائمتك فاضية", "Your list is empty")}
        note={tr("اضغط على القلب في أي كتاب، ونبّهك لما تقرب من جناحه.", "Tap the heart on any book.")}
      >
        <a className="btn" href="#/search">
          {tr("ابحث عن كتاب", "Find a book")}
        </a>
      </Empty>
    );
  return (
    <>
      {groups.map((g) => (
        <section key={g.name}>
          <div className="line">
            <span>
              <h3>{g.name}</h3>
              {g.at && <small>{booth(g.at.hall, g.at.code)}</small>}
            </span>
            <small>
              {g.at && spot?.hall === g.at.hall && spot.code === g.at.code
                ? tr("أنت هنا الآن", "You are here")
                : g.at && halls && meters(halls, spot, g.at)}
            </small>
          </div>
          {g.books.map((b) => (
            <BookRow key={b.id} book={b} action={<Heart bookId={b.id} />} />
          ))}
        </section>
      ))}
    </>
  );
}

export function Wishlist({ spot }: { spot: Spot }) {
  const { me, setMe } = useApp();
  const [tab, setTab] = useState("books");
  const saved = useData<any[]>(tab === "posts" ? "/posts/saved" : null);
  const { run } = useAction();
  return (
    <main>
      <Back />
      <Title note={tr("متاحة بدون إنترنت، ومرتبة من الأقرب إلى الأبعد.", "Works offline, sorted nearest first.")}>
        {tr("أمنياتي", "My wishlist")}
      </Title>
      <Toggle
        label={tr("نبّهني لما أقرب من جناح فيه كتاب من قائمتي", "Alert me near a wishlist booth")}
        checked={me!.settings.proximity}
        onChange={(proximity) => {
          if (proximity && typeof Notification !== "undefined") void Notification.requestPermission();
          void run(async () => setMe(await api("PATCH", "/me", { settings: { ...me!.settings, proximity } })));
        }}
      />
      <p>
        <a className="link" href="#/map">
          {spot
            ? tr(`مكانك: ${booth(spot.hall, spot.code)} (غيّره)`, `You are at ${booth(spot.hall, spot.code)} (change)`)
            : tr("حدّد مكانك على الخريطة", "Set your position on the map")}
        </a>
      </p>
      <Tabs
        tabs={[
          ["books", tr("كتب", "Books")],
          ["posts", tr("منشورات محفوظة", "Saved posts")],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "books" ? (
        <WishlistGroups spot={spot} />
      ) : saved.data?.length ? (
        saved.data.map((p) => <PostCard key={p.id} post={p} />)
      ) : (
        <p className="muted">{tr("مفيش منشورات محفوظة.", "No saved posts.")}</p>
      )}
      <a className="btn ghost" href="#/shared">
        {tr("أمنيات مشتركة مع صديق", "Shared wishlist")}
      </a>
    </main>
  );
}

export function SharedList({ code }: { code: string }) {
  const { data, loading } = useData("/shared");
  const { data: publishers } = useData<any[]>("/publishers");
  const [input, setInput] = useState(code);
  const { busy, run } = useAction();
  const { toast } = useApp();
  return (
    <main>
      <Back />
      <Title note={data?.members.map((m: any) => m.name).join("، ")}>{tr("أمنيات مشتركة", "Shared wishlist")}</Title>
      {loading ? (
        <Skeleton />
      ) : !data ? (
        <>
          <button className="btn" disabled={busy} onClick={() => run(() => api("POST", "/shared", {}))}>
            {tr("ابدأ قائمة مشتركة", "Start a shared list")}
          </button>
          <Field
            label={tr("أو اكتب كود دعوة من صديقك", "Or enter a friend's code")}
            value={input}
            onChange={setInput}
            dir="ltr"
          />
          <button
            className="btn ghost"
            disabled={busy || !input}
            onClick={() => run(() => api("POST", "/shared", { code: input }))}
          >
            {tr("انضم", "Join")}
          </button>
        </>
      ) : (
        <>
          <button
            className="btn ghost"
            onClick={() =>
              navigator.clipboard.writeText(`${location.href.split("#")[0]}#/shared?code=${data.code}`).then(
                () => toast(tr("اتنسخ الرابط.", "Link copied.")),
                () => toast(data.code),
              )
            }
          >
            {tr("انسخ رابط الدعوة", "Copy invite link")} ({data.code})
          </button>
          <div className="field">
            <label htmlFor="meet">{tr("نقطة اللقاء", "Meeting point")}</label>
            <select
              id="meet"
              value={data.meet}
              onChange={(e) => run(() => api("PATCH", "/shared", { meet: e.target.value }))}
            >
              <option value="">{tr("اختاروا جناح", "Choose a booth")}</option>
              {publishers?.flatMap((p) =>
                p.booths.map((b: any) => {
                  const text = `${p.name}، ${booth(b.hall, b.code)}`;
                  return (
                    <option key={b.id + p.id} value={text}>
                      {text}
                    </option>
                  );
                }),
              )}
            </select>
          </div>
          {data.items.map((i: any) => (
            <BookRow
              key={i.bookId + i.by}
              book={i.book}
              note={
                <small>
                  {tr("أضافها", "Added by")}: {i.by}
                </small>
              }
            />
          ))}
          <button className="link bad" onClick={() => run(() => api("PATCH", "/shared", { leave: true }))}>
            {tr("الخروج من القائمة", "Leave the list")}
          </button>
        </>
      )}
    </main>
  );
}

export function Shelves() {
  const { data } = useData<any[]>("/shelves");
  const { me } = useApp();
  const { data: author } = useData<{ books: BookView[] }>(me?.isAuthor ? `/authors/${me.id}` : null);
  const [tab, setTab] = useState("reading");
  const [edit, setEdit] = useState<any>(null);
  const [rate, setRate] = useState<any>(null);
  const [stars, setStars] = useState(0);
  const { busy, run } = useAction();
  const rows = (data ?? []).filter((r) => r.shelf === tab);
  const count = (s: string) => data?.filter((r) => r.shelf === s).length;
  const put = (id: string, body: object) => api("PUT", `/shelves/${id}`, body);
  const bought = (data ?? []).filter((r) => r.purchased);
  return (
    <main>
      <Title note={tr("خاصة بك", "Private to you")}>{tr("رفوفي", "My shelves")}</Title>
      <Tabs
        tabs={[
          ["want", tr("أريد قراءته", "Want"), count("want")],
          ["reading", tr("أقرأ الآن", "Reading"), count("reading")],
          ["done", tr("انتهيت منه", "Finished"), count("done")],
          ["bought", tr("اشتريتها", "Bought"), bought.length],
          ...(me?.isAuthor
            ? [["mine", tr("كتبي", "My books"), author?.books.length] as [string, string, number?]]
            : []),
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "mine" &&
        (!author ? (
          <Skeleton />
        ) : author.books.length ? (
          author.books.map((b) => <BookRow key={b.id} book={b} />)
        ) : (
          <p className="muted">{tr("مفيش كتب باسمك لسه.", "No books under your name yet.")}</p>
        ))}
      {!data ? (
        <Skeleton />
      ) : (
        (tab === "bought" ? bought : rows).map((r) => (
          <div key={r.id} className="post">
            <div className="row" style={{ border: 0, padding: 0 }}>
              <a className="row-main" href={`#/book/${r.bookId}`}>
                <Cover book={r.book} small />
                <span>
                  <b className="book-title">{r.book.title}</b>
                  <span>{r.book.author}</span>
                </span>
              </a>
            </div>
            {r.shelf === "reading" && tab !== "bought" && (
              <>
                <div className="progress">
                  <i style={{ width: `${(100 * r.page) / r.book.pages}%` }} />
                </div>
                <div className="line" style={{ border: 0 }}>
                  <small>
                    {num(r.page)} {tr("من", "of")} {num(r.book.pages)} {tr("صفحة", "pages")}
                  </small>
                  <button className="btn ghost small" onClick={() => setEdit({ ...r })}>
                    {tr("حدّث التقدم", "Update")}
                  </button>
                </div>
              </>
            )}
            {r.shelf === "done" &&
              (r.rating ? (
                <Stars value={r.rating} label={tr("تقييمك", "Your rating")} />
              ) : (
                <button
                  className="btn ghost small"
                  onClick={() => {
                    setStars(0);
                    setRate(r);
                  }}
                >
                  {tr("قيّم الكتاب", "Rate")}
                </button>
              ))}
            {r.shelf === "want" && (
              <button
                className="btn ghost small"
                disabled={busy}
                onClick={() => run(() => put(r.bookId, { shelf: "reading" }))}
              >
                {tr("ابدأ القراءة", "Start reading")}
              </button>
            )}
            <button className="link bad" onClick={() => run(() => api("DELETE", `/shelves/${r.bookId}`))}>
              {tr("إزالة", "Remove")}
            </button>
          </div>
        ))
      )}
      {data && tab !== "mine" && !(tab === "bought" ? bought : rows).length && (
        <Empty
          title={tr("الرف فاضي", "This shelf is empty")}
          note={tr("أضف كتاباً من صفحته.", "Add a book from its page.")}
        />
      )}
      {edit && (
        <Sheet title={tr("حدّث تقدمك", "Your progress")} onClose={() => setEdit(null)}>
          <p className="book-title">{edit.book.title}</p>
          <Field
            label={tr(`الصفحة (من ${num(edit.book.pages)})`, `Page (of ${edit.book.pages})`)}
            type="number"
            min={0}
            max={edit.book.pages}
            value={String(edit.page)}
            onChange={(v) => setEdit({ ...edit, page: Math.max(0, Math.min(edit.book.pages, Number(v) || 0)) })}
          />
          <input
            type="range"
            min={0}
            max={edit.book.pages}
            value={edit.page}
            onChange={(e) => setEdit({ ...edit, page: Number(e.target.value) })}
            aria-label={tr("الصفحة", "Page")}
            style={{ width: "100%" }}
          />
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await put(edit.bookId, { page: edit.page });
                setEdit(null);
              })
            }
          >
            {tr("حفظ", "Save")}
          </button>
          <button
            className="btn ghost"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await put(edit.bookId, { shelf: "done", page: edit.book.pages });
                setStars(0);
                setRate(edit);
                setEdit(null);
              })
            }
          >
            {tr("خلّصت الكتاب", "I finished it")}
          </button>
        </Sheet>
      )}
      {rate && (
        <Sheet title={tr("قيّم الكتاب", "Rate the book")} onClose={() => setRate(null)}>
          <p className="book-title">{rate.book.title}</p>
          <Stars value={stars} onChange={setStars} label={tr("التقييم", "Rating")} />
          <p>
            <small>{tr("التقييم بالنجوم فقط.", "Stars only.")}</small>
          </p>
          <button
            className="btn"
            disabled={busy || !stars}
            onClick={() =>
              run(async () => {
                await put(rate.bookId, { rating: stars });
                setRate(null);
              })
            }
          >
            {tr("حفظ التقييم", "Save")}
          </button>
        </Sheet>
      )}
    </main>
  );
}

const statusName = (s: string) =>
  ({
    new: tr("الدار تؤكد التوفر", "Awaiting the publisher"),
    ready: tr("جاهز للاستلام", "Ready to collect"),
    unavailable: tr("غير متوفر", "Not available"),
    delivered: tr("اتسلّم، أكّد الاستلام", "Handed over, please confirm"),
    received: tr("تم الاستلام", "Received"),
    cancelled: tr("ملغي", "Cancelled"),
  })[s] ?? s;
export { statusName };

export function Cart({ spot }: { spot: Spot }) {
  const { data } = useData<{ bookId: string; qty: number; book: BookView }[]>("/cart");
  const { busy, run } = useAction();
  const total = data?.reduce((sum, i) => sum + i.qty * i.book.price * (1 - i.book.discount / 100), 0) ?? 0;
  const qty = (id: string, n: number) => run(() => api("PUT", `/cart/${id}`, { qty: n }));
  return (
    <main>
      <Back />
      <Title>{tr("سلة الحجز", "Reservation cart")}</Title>
      {!data ? (
        <Skeleton />
      ) : !data.length ? (
        <Empty title={tr("السلة فاضية", "Your cart is empty")}>
          <a className="btn" href="#/search">
            {tr("ابحث عن كتاب", "Find a book")}
          </a>
        </Empty>
      ) : (
        <>
          {data.map((i) => (
            <div className="row" key={i.bookId}>
              <a className="row-main" href={`#/book/${i.bookId}`}>
                <Cover book={i.book} small />
                <span>
                  <b className="book-title">{i.book.title}</b>
                  <span>{i.book.publisher?.name}</span>
                </span>
              </a>
              <button
                className="btn ghost small"
                disabled={busy}
                onClick={() => qty(i.bookId, i.qty - 1)}
                aria-label={tr("أقل", "Less")}
              >
                −
              </button>
              <b>{num(i.qty)}</b>
              <button
                className="btn ghost small"
                disabled={busy || i.qty >= 10}
                onClick={() => qty(i.bookId, i.qty + 1)}
                aria-label={tr("أكثر", "More")}
              >
                +
              </button>
            </div>
          ))}
          {total > 0 && (
            <p>
              <b>
                {tr("الإجمالي عند الدار", "Total at the booth")}: {num(Math.round(total * 100) / 100)}{" "}
                {tr("ج.م", "EGP")}
              </b>
            </p>
          )}
          <p className="box">
            {tr(
              "مفيش دفع في التطبيق، هتدفع للدار عند الاستلام من الجناح.",
              "No payment in the app. You pay at the booth.",
            )}
          </p>
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(
                async () => {
                  await api("POST", "/orders");
                  go("/orders");
                },
                tr("تم الحجز.", "Reserved."),
              )
            }
          >
            {tr("تأكيد الحجز", "Confirm reservation")}
          </button>
        </>
      )}
      <h2>{tr("ماتنساش أمنياتك", "Don't forget your wishlist")}</h2>
      <WishlistGroups spot={spot} />
    </main>
  );
}

export function Orders() {
  const { data } = useData<any[]>("/orders");
  const { busy, run } = useAction();
  const act = (id: string, action: string, done: string) => run(() => api("POST", `/orders/${id}/${action}`), done);
  return (
    <main>
      <Back />
      <Title>{tr("طلباتي", "My reservations")}</Title>
      {!data ? (
        <Skeleton />
      ) : !data.length ? (
        <Empty title={tr("مفيش طلبات", "No reservations yet")} />
      ) : (
        data.map((o) => (
          <article className="box" key={o.id}>
            <div className="line">
              <span>
                <b dir="ltr">{o.number}</b>
                <small>{when(o.createdAt)}</small>
              </span>
              <b className={o.status === "unavailable" || o.status === "cancelled" ? "bad" : "ok"}>
                {statusName(o.status)}
              </b>
            </div>
            {o.items.map((i: any) => (
              <p key={i.bookId}>
                {i.title} × {num(i.qty)}
              </p>
            ))}
            {o.publisher && (
              <p>
                <a href={`#/publisher/${o.publisher.id}`}>{o.publisher.name}</a>
                {o.publisher.booths[0] && `، ${booth(o.publisher.booths[0].hall, o.publisher.booths[0].code)}`}
              </p>
            )}
            {o.status === "ready" && (
              <>
                <Qr value={o.number} />
                <p className="center">
                  <small>{tr("اعرض الرمز على عامل الدار.", "Show this code at the booth.")}</small>
                </p>
              </>
            )}
            {o.status === "delivered" && (
              <button
                className="btn"
                disabled={busy}
                onClick={() => act(o.id, "received", tr("اتضاف الكتاب لرفوفك.", "Added to your shelves."))}
              >
                {tr("أكّد الاستلام", "Confirm receipt")}
              </button>
            )}
            {(o.status === "new" || o.status === "ready") && (
              <>
                {o.publisher?.booths[0] && (
                  <a
                    className="btn ghost"
                    href={`#/map?hall=${o.publisher.booths[0].hall}&to=${o.publisher.booths[0].code}`}
                  >
                    {tr("وصّلني للجناح", "Directions")}
                  </a>
                )}
                <button
                  className="link bad"
                  disabled={busy}
                  onClick={() => act(o.id, "cancel", tr("اتلغى الحجز.", "Cancelled."))}
                >
                  {tr("إلغاء الحجز", "Cancel")}
                </button>
              </>
            )}
            {o.status === "received" && (
              <a className="link" href={`#/rate/${o.publisherId}`}>
                {tr("قيّم الدار", "Rate the publisher")}
              </a>
            )}
          </article>
        ))
      )}
    </main>
  );
}

export function Rate({ id }: { id: string }) {
  const { data } = useData(`/publishers/${id}`);
  const [stars, setStars] = useState(0);
  const { busy, run } = useAction();
  return (
    <main>
      <Back />
      <Title note={tr("مرة واحدة لكل دار.", "Once per publisher.")}>{tr("قيّم الدار", "Rate the publisher")}</Title>
      <h2>{data?.name}</h2>
      <Stars value={stars} onChange={setStars} label={data?.name ?? ""} />
      <button
        className="btn"
        disabled={busy || !stars}
        onClick={() =>
          run(
            async () => {
              await api("PUT", `/ratings/publisher/${id}`, { stars });
              go("/orders");
            },
            tr("وصل تقييمك.", "Thank you."),
          )
        }
      >
        {tr("إرسال التقييم", "Send")}
      </button>
    </main>
  );
}

export function Tickets() {
  const { data } = useData<any[]>("/tickets");
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ holder: "", code: "", date: "", fileId: "" });
  const [images, setImages] = useState<Record<string, string>>({});
  const { busy, run } = useAction();
  useEffect(() => {
    // Uploaded tickets are kept on the device so they open at the gate without a network.
    for (const t of data ?? [])
      if (t.fileId) {
        const key = `bv.ticket:${t.fileId}`;
        const cached = localStorage.getItem(key);
        if (cached) setImages((i) => ({ ...i, [t.fileId]: cached }));
        else
          api("GET", `/files/${t.fileId}`).then(
            (f) => {
              const url = `data:${f.type};base64,${f.data}`;
              try {
                localStorage.setItem(key, url);
              } catch {
                /* too large to keep */
              }
              setImages((i) => ({ ...i, [t.fileId]: url }));
            },
            () => {},
          );
      }
  }, [data]);
  return (
    <main>
      <Back />
      <Title
        note={tr(
          "اشترِ من القناة الرسمية للمعرض، واحفظ تذكرتك هنا لعرضها عند البوابة.",
          "Buy through the fair's official channel and keep the ticket here.",
        )}
      >
        {tr("تذاكري", "My tickets")}
      </Title>
      {data?.map((t) => (
        <div className="box ticket" key={t.id}>
          <h3>{tr("تذكرة دخول", "Entry ticket")}</h3>
          <p>
            {t.holder}
            {t.date && `، ${t.date}`}
          </p>
          <hr />
          {t.code && (
            <>
              <Qr value={t.code} />
              <p dir="ltr">{t.code}</p>
            </>
          )}
          {t.fileId &&
            images[t.fileId] &&
            (images[t.fileId].startsWith("data:image") ? (
              <img src={images[t.fileId]} alt={tr("صورة التذكرة", "Ticket")} style={{ maxWidth: "100%" }} />
            ) : (
              <a className="btn ghost" href={images[t.fileId]} download="ticket.pdf">
                {tr("افتح ملف التذكرة", "Open ticket file")}
              </a>
            ))}
          <button className="link bad" onClick={() => run(() => api("DELETE", `/tickets/${t.id}`))}>
            {tr("حذف", "Delete")}
          </button>
        </div>
      ))}
      {data && !data.length && <p className="muted">{tr("مفيش تذاكر محفوظة.", "No saved tickets.")}</p>}
      <button className="btn ghost" onClick={() => setAdding(true)}>
        {tr("إضافة تذكرة", "Add a ticket")}
      </button>
      {adding && (
        <Sheet title={tr("إضافة تذكرة", "Add a ticket")} onClose={() => setAdding(false)}>
          <Field
            label={tr("اسم صاحب التذكرة", "Holder")}
            value={form.holder}
            onChange={(holder) => setForm({ ...form, holder })}
          />
          <Field
            label={tr("يوم الزيارة", "Visit date")}
            type="date"
            min="2027-01-20"
            max="2027-02-02"
            value={form.date}
            onChange={(date) => setForm({ ...form, date })}
          />
          <Field
            label={tr("الصق كود الحجز أو محتوى الـ QR", "Paste the booking code")}
            value={form.code}
            onChange={(code) => setForm({ ...form, code })}
            dir="ltr"
          />
          <div className="field">
            <label htmlFor="tf">{tr("أو ارفع صورة أو PDF", "Or upload an image or PDF")}</label>
            <input
              id="tf"
              type="file"
              accept="image/png,image/jpeg,application/pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f)
                  void run(
                    async () => {
                      const saved = await upload("ticket", f);
                      setForm((x) => ({ ...x, fileId: saved.id }));
                    },
                    tr("اترفع الملف.", "Uploaded."),
                  );
              }}
            />
          </div>
          <button
            className="btn"
            disabled={busy || !form.holder || (!form.code && !form.fileId)}
            onClick={() =>
              run(async () => {
                await api("POST", "/tickets", form);
                setAdding(false);
                setForm({ holder: "", code: "", date: "", fileId: "" });
              })
            }
          >
            {tr("حفظ", "Save")}
          </button>
        </Sheet>
      )}
    </main>
  );
}
export function Notifications() {
  const { data } = useData<any[]>("/notifications");
  const [tab, setTab] = useState("all");
  const { run } = useAction();
  useEffect(() => {
    if (data?.some((n) => !n.read)) void run(() => api("POST", "/notifications/read"));
  }, [data]);
  const list = data?.filter((n) => tab === "all" || n.category === tab);
  return (
    <main>
      <Back />
      <Title>{tr("الإشعارات", "Notifications")}</Title>
      <Tabs
        tabs={[
          ["all", tr("الكل", "All")],
          ["orders", tr("الطلبات", "Orders")],
          ["wishlist", tr("الأمنيات", "Wishlist")],
          ["events", tr("الفعاليات", "Events")],
          ["community", tr("المجتمع", "Community")],
        ]}
        value={tab}
        onChange={setTab}
      />
      {!list ? (
        <Skeleton />
      ) : list.length ? (
        list.map((n) => (
          <a key={n.id} className="line" href={`#${n.link}`}>
            <span>
              {n.read ? n[lang] : <b>● {n[lang]}</b>}
              <small>{when(n.createdAt)}</small>
            </span>
          </a>
        ))
      ) : (
        <p className="muted">{tr("مفيش إشعارات.", "Nothing here.")}</p>
      )}
    </main>
  );
}

export function Settings() {
  const { me, setMe } = useApp();
  const [confirm, setConfirm] = useState(false);
  const { busy, run } = useAction();
  const patch = (body: object) => run(async () => setMe(await api("PATCH", "/me", body)));
  const link = (to: string, text: string) => (
    <a className="line" href={`#${to}`}>
      <span>{text}</span>
      <span>‹</span>
    </a>
  );
  const logout = () =>
    run(async () => {
      await api("POST", "/auth/logout").catch(() => {});
      sessionStorage.removeItem("bv.entered");
      setToken("");
      setMe(null);
      go("/login");
    });
  const house = me?.role === "publisher_owner" || me?.role === "publisher_staff";
  const can = (p: string) => me?.role === "publisher_owner" || me?.permissions.includes(p as never);
  return (
    <main>
      <Title note={me?.name}>{tr("الإعدادات", "Settings")}</Title>
      {me && (me.role === "publisher_owner" || me.role === "publisher_staff" || me.isAuthor) && <Photo />}
      {me?.role === "publisher_staff" && (
        <>
          <h2>{tr("صلاحياتك", "Your permissions")}</h2>
          {me.permissions.length ? (
            me.permissions.map((p) => (
              <p key={p} className="line">
                {permissionNames()[p]}
              </p>
            ))
          ) : (
            <p className="muted">{tr("صاحب الدار لسه ما حددش صلاحيات.", "No permissions yet.")}</p>
          )}
        </>
      )}
      {house && (
        <>
          <h2>{tr("دار النشر", "Publisher")}</h2>
          {(me!.role === "publisher_owner" || can("stats")) && link("/house", tr("إحصاءات الدار", "Publisher figures"))}
          {can("orders") && link("/house/orders", tr("طلبات الحجز", "Reservations"))}
          {link("/assistant", tr("المساعد", "Assistant"))}
          {can("import") && link("/house/import", tr("رفع ملف Excel للكتب", "Upload books from Excel"))}
          {me!.role === "publisher_owner" && link("/house/team", tr("العاملين وصلاحياتهم", "Staff and permissions"))}
          {me!.role === "publisher_owner" &&
            link("/house/booth", tr("ملف الدار والأجنحة", "Publisher profile and booths"))}
          {can("offers") && link("/house/offers", tr("العروض", "Offers"))}
          {can("posts") && link("/house/event", tr("فعالية جديدة", "New event"))}
          {can("posts") && link("/community", tr("النشر في المجتمع", "Post to the community"))}
        </>
      )}
      {me && !["publisher_owner", "admin"].includes(me.role) && (
        <Toggle
          label={tr("كود على البريد عند كل دخول (تحقق بخطوتين)", "Email code at each sign-in (two-step)")}
          checked={Boolean(me.settings.twoStep)}
          onChange={(twoStep) => patch({ settings: { ...me.settings, twoStep } })}
        />
      )}
      {me && !house && (
        <>
          <h2>{tr("مشترياتي", "Shopping")}</h2>
          {link("/orders", tr("طلباتي", "My reservations"))}
          {link("/cart", tr("سلة الحجز", "Cart"))}
          {link("/wishlist", tr("أمنياتي", "Wishlist"))}
          {link("/tickets", tr("تذاكري", "Tickets"))}
        </>
      )}
      {me?.isAuthor && (
        <>
          <h2>{tr("الكاتب", "Author")}</h2>
          {link(`/author/${me.id}`, tr("صفحتي", "My page"))}
          {link("/signing", tr("إعلان حفل توقيع", "Announce a signing"))}
        </>
      )}
      {me?.role === "admin" && link("/admin", tr("لوحة المالك والمراجعة", "Owner dashboard"))}
      <h2>{tr("عام", "General")}</h2>
      <button className="line" onClick={switchLang}>
        <span>{tr("اللغة", "Language")}</span>
        <span>{tr("عربي", "English")}</span>
      </button>
      {link("/accessibility", tr("إمكانية الوصول", "Accessibility"))}
      {me && (
        <Toggle
          label={tr("إشعارات الفعاليات", "Event notifications")}
          checked={me.settings.eventAlerts}
          onChange={(eventAlerts) => patch({ settings: { ...me.settings, eventAlerts } })}
        />
      )}
      {me && !house && (
        <>
          <h2>{tr("الخصوصية", "Privacy")}</h2>
          <Toggle
            label={tr("استخدام نشاطي لترشيح الكتب", "Use my activity for recommendations")}
            checked={me.consents.recommend}
            onChange={(recommend) => patch({ consents: { ...me.consents, recommend } })}
          />
          <Toggle
            label={tr("إحصاءات مجهولة الهوية", "Anonymous statistics")}
            checked={me.consents.stats}
            onChange={(stats) => patch({ consents: { ...me.consents, stats } })}
          />
          {link("/profile", tr("تعديل الملف الشخصي", "Edit profile"))}
          {!me.isAuthor && me.role === "reader" && link("/author-apply", tr("طلب حساب كاتب", "Apply as an author"))}
          {me.role === "reader" && (
            <button className="link bad" onClick={() => setConfirm(true)}>
              {tr("حذف حسابي وبياناتي", "Delete my account")}
            </button>
          )}
        </>
      )}
      {link("/privacy", tr("الخصوصية والشروط", "Privacy and terms"))}
      {me ? (
        <button className="link bad" onClick={logout}>
          {tr("تسجيل الخروج", "Sign out")}
        </button>
      ) : (
        <a className="btn" href="#/login">
          {tr("تسجيل الدخول", "Sign in")}
        </a>
      )}
      {confirm && (
        <Sheet title={tr("حذف بياناتك؟", "Delete your data?")} onClose={() => setConfirm(false)}>
          <p>{tr("هنحذف حسابك ورفوفك وأمنياتك نهائياً.", "Your account, shelves and wishlist are removed for good.")}</p>
          <button className="btn" onClick={() => setConfirm(false)}>
            {tr("إلغاء", "Keep")}
          </button>
          <button
            className="btn danger"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await api("DELETE", "/me");
                setToken("");
                setMe(null);
                go("/");
              })
            }
          >
            {tr("حذف نهائياً", "Delete")}
          </button>
        </Sheet>
      )}
    </main>
  );
}

export function Profile() {
  const { me, setMe } = useApp();
  const [form, setForm] = useState({ name: me!.name, bio: me!.bio, interests: me!.interests });
  const { busy, run } = useAction();
  return (
    <main>
      <Back />
      <Title>{tr("الملف الشخصي", "Profile")}</Title>
      <Field label={tr("الاسم", "Name")} value={form.name} onChange={(name) => setForm({ ...form, name })} />
      <Area label={tr("نبذة", "About")} value={form.bio} onChange={(bio) => setForm({ ...form, bio })} max={400} />
      <label>{tr("اهتماماتك", "Interests")}</label>
      <Chips
        options={categoryOptions()}
        selected={form.interests}
        onToggle={(id) => setForm({ ...form, interests: toggle(form.interests, id) })}
      />
      <button
        className="btn"
        disabled={busy}
        onClick={() => run(async () => setMe(await api("PATCH", "/me", form)), tr("اتحفظ.", "Saved."))}
      >
        {tr("حفظ", "Save")}
      </button>
    </main>
  );
}

export function Accessibility() {
  const [a, save] = useStored("bv.access", defaultAccess);
  const row = (
    key: "contrast" | "stepFree" | "voice" | "vibrate" | "simple" | "still",
    label: string,
    note: string,
  ) => <Toggle label={label} note={note} checked={a[key]} onChange={(v) => save({ ...a, [key]: v })} />;
  return (
    <main>
      <Back />
      <Title note={tr("تتطبّق على التطبيق كله على هذا الجهاز.", "Applies to the whole app on this device.")}>
        {tr("إمكانية الوصول", "Accessibility")}
      </Title>
      <Toggle
        label={tr("وضع ذوي الهمم", "Accessibility mode")}
        note={tr("خط وأزرار أكبر، تباين أعلى، وردود المساعد بصوت", "Larger text and buttons, high contrast, spoken answers")}
        checked={a.voice && a.simple && a.size >= 2}
        onChange={(on) => save({ ...a, size: on ? 2 : 1, voice: on, simple: on, contrast: on, stepFree: on })}
      />
      <label>{tr("حجم الخط", "Text size")}</label>
      <div className="chips">
        {[0, 1, 2, 3].map((n) => (
          <button
            key={n}
            className="chip"
            aria-pressed={a.size === n}
            onClick={() => save({ ...a, size: n })}
            style={{ fontSize: `${0.8 + n * 0.2}rem` }}
          >
            {tr("أ", "A")}
          </button>
        ))}
      </div>
      {row("contrast", tr("تباين عالٍ", "High contrast"), tr("ألوان أوضح للنص والأزرار", "Clearer text and buttons"))}
      {row(
        "vibrate",
        tr("اهتزاز مع التنبيهات", "Vibrate on alerts"),
        tr("التنبيهات تظهر نصاً وتهتز", "Alerts show as text and vibrate"),
      )}
      {row("simple", tr("الوضع المبسّط", "Simple mode"), tr("أيقونات وأزرار أكبر", "Larger icons and buttons"))}
      {row("still", tr("تقليل الحركة", "Reduce motion"), tr("بدون حركات انتقالية", "No animations"))}
      {row(
        "stepFree",
        tr("أحتاج مساراً بدون سلالم", "I need step-free routes"),
        tr("ننبّهك أن بيانات المنحدرات غير متوفرة بعد", "Ramp data is not available yet"),
      )}
      <p>
        <small>{tr("زر «اسمع الإرشاد» في الخريطة يقرأ الاتجاهات بصوت.", "The map can read directions aloud.")}</small>
      </p>
    </main>
  );
}

function Photo() {
  const { me } = useApp();
  const { data } = useData<{ image: string }>("/me/avatar");
  const { busy, run } = useAction();
  const pick = (file?: File) =>
    file &&
    run(async () => {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 192;
      const side = Math.min(bitmap.width, bitmap.height);
      canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 192, 192);
      await api("PUT", "/me/avatar", { image: canvas.toDataURL("image/jpeg", 0.8) });
    }, tr("الصورة اتحفظت.", "Photo saved."));
  return (
    <div className="box flex">
      <Avatar name={me!.name} src={data?.image} />
      {me!.role === "publisher_staff" ? (
        <span className="grow">{tr("بتظهر بصورة دار النشر.", "You appear with the publisher's photo.")}</span>
      ) : (
        <label className="grow">
          {tr("صورة الحساب", "Account photo")}
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      )}
    </div>
  );
}
