import { useEffect, useState } from "react";
import { PERMISSIONS, type Book, type Order } from "../../../backend/src/core/types";
import { api, upload } from "../lib/api";
import { go, useAction, useApp, useData } from "../lib/app";
import {
  booth,
  categoryName,
  categoryOptions,
  hallName,
  languageName,
  languageOptions,
  num,
  tr,
  when,
} from "../lib/i18n";
import {
  Area,
  Back,
  Check,
  Chips,
  Empty,
  Field,
  Plate,
  Problem,
  Select,
  Sheet,
  Skeleton,
  Tabs,
  Title,
  toggle,
} from "../ui/kit";
import { Booths, HouseDetails, permissionNames, ReviewStatus } from "./auth";
import { statusName } from "./mine";

const can = (me: { role: string; permissions: string[] }, p: string) =>
  me.role === "publisher_owner" || me.permissions.includes(p);

/** Nothing in the dashboard works before the application is approved. */
export function HouseGate({ children }: { children: React.ReactNode }) {
  const { data, error } = useData("/house");
  if (error)
    return (
      <main>
        <Problem message={error} />
      </main>
    );
  if (!data)
    return (
      <main>
        <Skeleton />
      </main>
    );
  if (data.status === "draft" || data.status === "rejected")
    return (
      <main>
        <Title note={data.reason}>{tr("كمّل تسجيل الدار", "Finish registration")}</Title>
        <a className="btn" href="#/signup/publisher">
          {tr("متابعة التسجيل", "Continue")}
        </a>
      </main>
    );
  if (data.status === "pending") return <ReviewStatus house={data} />;
  return <>{children}</>;
}

const HouseHeader = ({ note }: { note: string }) => {
  const { data } = useData("/house");
  const at = data?.booths[0];
  return (
    <header className="topbar">
      {at && <Plate hall={at.hall} code={at.code} />}
      <span className="grow">
        <h3>{data?.name}</h3>
        <small>{note}</small>
      </span>
      <a className="iconbtn" href="#/notifications" aria-label={tr("الإشعارات", "Notifications")}>
        <Unread />
      </a>
    </header>
  );
};
function Unread() {
  const { data } = useData<{ read: boolean }[]>("/notifications");
  const n = data?.filter((x) => !x.read).length ?? 0;
  return (
    <>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden="true"
      >
        <path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4l2-2Zm4 4a2 2 0 0 0 4 0" />
      </svg>
      {n > 0 && <span className="badge">{num(n)}</span>}
    </>
  );
}

export function Dashboard() {
  const { me } = useApp();
  const { data } = useData("/house/stats");
  return (
    <>
      <HouseHeader note={tr("إحصاءات اليوم", "Today")} />
      <main>
        {!data ? (
          <Skeleton rows={2} />
        ) : (
          <>
            <div className="figures">
              <div>
                <b>{num(data.views)}</b>
                <small>{tr("مشاهدة كتب", "Book views")}</small>
              </div>
              <div>
                <b>{num(data.searches)}</b>
                <small>{tr("عملية بحث وصلت لكتبك", "Searches")}</small>
              </div>
              <div>
                <b>{num(data.wishes)}</b>
                <small>{tr("إضافة لأمنيات", "Wishlist adds")}</small>
              </div>
            </div>
            <p>
              <small>
                {tr(
                  "تُحسب من الزوار الذين وافقوا على الإحصاءات فقط.",
                  "Only visitors who allowed statistics are counted.",
                )}
              </small>
            </p>
            <h2>{tr("الأكثر بحثاً اليوم", "Most searched today")}</h2>
            {data.top.length ? (
              data.top.map((t: any) => (
                <div key={t.title} className="line">
                  <span>{t.title}</span>
                  <small>{num(t.count)}</small>
                </div>
              ))
            ) : (
              <p className="muted">{tr("لسه مفيش بحث النهارده.", "No searches yet today.")}</p>
            )}
          </>
        )}
        <div className="actions">
          {can(me!, "books") && (
            <a className="btn ghost" href="#/house/book/new">
              {tr("إضافة كتاب", "Add book")}
            </a>
          )}
          {can(me!, "offers") && (
            <a className="btn ghost" href="#/house/offers">
              {tr("عرض جديد", "New offer")}
            </a>
          )}
          {can(me!, "posts") && (
            <a className="btn ghost" href="#/house/event">
              {tr("فعالية جديدة", "New event")}
            </a>
          )}
        </div>
        {can(me!, "posts") && (
          <a className="btn" href="#/community">
            {tr("انشر في المجتمع", "Post to the community")}
          </a>
        )}
      </main>
    </>
  );
}

const missingName: Record<string, [string, string]> = {
  author: ["الكاتب", "author"],
  language: ["اللغة", "language"],
  pages: ["عدد الصفحات", "pages"],
  category: ["التصنيف", "category"],
  translator: ["المترجم", "translator"],
};

function HouseSwitch() {
  const { me } = useApp();
  return (
    <div className="chips">
      {["books", "import", "availability"].some((x) => can(me!, x)) && (
        <a className="chip" href="#/house/catalogue" aria-current={location.hash.startsWith("#/house/catalogue") ? "page" : undefined}>{tr("المنتجات", "Products")}</a>
      )}
      {can(me!, "orders") && (
        <a className="chip" href="#/house/orders" aria-current={location.hash.startsWith("#/house/orders") ? "page" : undefined}>{tr("الطلبات", "Orders")}</a>
      )}
    </div>
  );
}

export function Catalogue() {
  const { me } = useApp();
  const { data, error } = useData<Book[]>("/house/books");
  const [q, setQ] = useState("");
  const { busy, run } = useAction();
  const list = data?.filter((b) => `${b.title} ${b.author}`.includes(q));
  const lacking = (b: Book) =>
    Object.entries(missingName)
      .filter(([k]) => (k === "translator" ? b.translated && !b.translator : !b[k as keyof Book]))
      .map(([, v]) => tr(...v))
      .join("، ");
  return (
    <>
      <HouseHeader note={data ? tr(`${num(data.length)} كتاب في الكتالوج`, `${data.length} books`) : ""} />
      <main>
      <HouseSwitch />
        <h1>{tr("الكتالوج", "Catalogue")}</h1>
        <div className="actions">
          {can(me!, "books") && (
            <a className="btn" href="#/house/book/new">
              {tr("إضافة كتاب", "Add book")}
            </a>
          )}
          {can(me!, "import") && (
            <a className="btn ghost" href="#/house/import">
              {tr("استيراد Excel", "Import Excel")}
            </a>
          )}
        </div>
        <div className="search">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr("ابحث في كتبك", "Search your books")}
            aria-label={tr("ابحث", "Search")}
          />
        </div>
        {error ? (
          <Problem message={error} />
        ) : !list ? (
          <Skeleton />
        ) : !list.length ? (
          <Empty title={tr("مفيش كتب لسه", "No books yet")} />
        ) : (
          list.map((b) => (
            <div className="row" key={b.id}>
              <span className="grow">
                <b className="book-title">{b.title}</b>
                <br />
                <small>
                  {num(b.pages)} {tr("صفحة", "pages")}، {languageName(b.language)}، {categoryName(b.category)}
                </small>
                <br />
                {b.draft ? (
                  <small className="bad">
                    ● {tr("مسودة، ينقصها", "Draft, missing")}: {lacking(b)}
                  </small>
                ) : (
                  <small className="ok">● {tr("ظاهر في البحث", "Visible in search")}</small>
                )}
              </span>
              {(can(me!, "availability") || can(me!, "books")) && (
                <button
                  className="chip"
                  aria-pressed={b.available}
                  disabled={busy}
                  onClick={() => run(() => api("PATCH", `/house/books/${b.id}`, { available: !b.available }))}
                >
                  {b.available ? tr("متوفر", "In stock") : tr("نفد", "Out")}
                </button>
              )}
              {can(me!, "availability") && <Stock book={b} />}
              {can(me!, "books") && (
                <a className="btn ghost small" href={`#/house/book/${b.id}`}>
                  {tr("تعديل", "Edit")}
                </a>
              )}
            </div>
          ))
        )}
      </main>
    </>
  );
}

const blank = {
  title: "",
  author: "",
  language: "ar",
  translated: false,
  translator: "",
  pages: "",
  category: "",
  about: "",
  price: "",
};

export function BookForm({ id }: { id: string }) {
  const { data } = useData<Book[]>("/house/books");
  const book = data?.find((b) => b.id === id);
  const [form, setForm] = useState(blank);
  const [consent, setConsent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const { busy, run } = useAction();
  const isNew = id === "new";
  useEffect(() => {
    if (book) setForm({ ...blank, ...book, pages: String(book.pages || ""), price: String(book.price || "") });
  }, [book?.id]);
  const set = (k: keyof typeof form) => (v: string) => setForm({ ...form, [k]: v });
  const save = () =>
    run(
      async () => {
        const { title, author, language, translated, translator, category, about } = form;
        const body = {
          title,
          author,
          language,
          translated,
          translator: translated ? translator : "",
          category,
          about,
          pages: Number(form.pages) || 0,
          price: Number(form.price) || 0,
        };
        await api(isNew ? "POST" : "PATCH", isNew ? "/house/books" : `/house/books/${id}`, body);
        go("/house/catalogue");
      },
      tr("اتحفظ الكتاب.", "Saved."),
    );
  if (!isNew && !book)
    return (
      <main>
        <Back />
        <Skeleton />
      </main>
    );
  return (
    <main>
      <Back />
      <Title note={tr("الكتاب الناقص يتحفظ كمسودة ولا يظهر في البحث.", "An incomplete book is saved as a draft.")}>
        {isNew ? tr("إضافة كتاب", "Add a book") : tr("تعديل كتاب", "Edit book")}
      </Title>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Field label={tr("اسم الكتاب", "Title")} value={form.title} onChange={set("title")} required maxLength={200} />
        <Field label={tr("اسم الكاتب", "Author")} value={form.author} onChange={set("author")} maxLength={120} />
        <div className="pair">
          <Field label={tr("عدد الصفحات", "Pages")} type="number" min={1} value={form.pages} onChange={set("pages")} />
          <Select
            label={tr("اللغة", "Language")}
            value={form.language}
            onChange={set("language")}
            options={languageOptions()}
          />
        </div>
        <Check checked={form.translated} onChange={(translated) => setForm({ ...form, translated })}>
          {tr("الكتاب مترجم", "This book is a translation")}
        </Check>
        {form.translated && (
          <Field label={tr("اسم المترجم", "Translator")} value={form.translator} onChange={set("translator")} />
        )}
        <Select
          label={tr("التصنيف", "Category")}
          value={form.category}
          onChange={set("category")}
          empty={tr("اختر", "Choose")}
          options={categoryOptions()}
        />
        <Area
          label={tr("نبذة عن الكتاب", "About")}
          value={form.about}
          onChange={set("about")}
          max={300}
          placeholder={tr("سطرين عن موضوع الكتاب", "Two lines about the book")}
        />
        <Field
          label={tr("السعر بالجنيه (اختياري)", "Price in EGP (optional)")}
          type="number"
          min={0}
          step="0.5"
          value={form.price}
          onChange={set("price")}
        />
        <button className="btn" disabled={busy}>
          {tr("حفظ", "Save")}
        </button>
      </form>
      {book && (
        <>
          <h2>{tr("نسخة PDF", "PDF copy")}</h2>
          <p>
            <small>
              {book.pdfStatus === "approved"
                ? tr("معتمدة ومتاحة للقراءة داخل التطبيق.", "Approved for in-app reading.")
                : book.pdfStatus === "pending"
                  ? tr("تحت مراجعة الإدارة.", "Under review.")
                  : book.pdfStatus === "rejected"
                    ? tr("اترفضت، ارفع ملف تاني.", "Rejected, upload again.")
                    : tr(
                        "لو الكاتب سامح بالنشر، ارفع الملف (حتى ٥ ميجا).",
                        "Upload if the author allows it (up to 5 MB).",
                      )}
            </small>
          </p>
          <input type="file" accept="application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <Check checked={consent} onChange={setConsent}>
            {tr("أقرّ بأن الكاتب وافق كتابةً على إتاحة النسخة", "The author agreed in writing to this copy")}
          </Check>
          <button
            className="btn ghost"
            disabled={busy || !file || !consent}
            onClick={() =>
              run(
                async () => {
                  const saved = await upload("pdf", file!);
                  await api("POST", `/house/books/${id}/pdf`, { fileId: saved.id, authorConsent: true });
                  setFile(null);
                },
                tr("اتبعت للمراجعة.", "Sent for review."),
              )
            }
          >
            {tr("رفع للمراجعة", "Submit")}
          </button>
          <button
            className="link bad"
            onClick={() =>
              confirm(tr("حذف الكتاب؟", "Delete this book?")) &&
              run(async () => {
                await api("DELETE", `/house/books/${id}`);
                go("/house/catalogue");
              })
            }
          >
            {tr("حذف الكتاب", "Delete book")}
          </button>
        </>
      )}
      {isNew && (
        <p>
          <a className="link" href="#/house/import">
            {tr("عندك كتب كتير؟ استورد من Excel", "Many books? Import from Excel")}
          </a>
        </p>
      )}
    </main>
  );
}

const TEMPLATE = [
  "اسم الكتاب",
  "اسم الكاتب",
  "اللغة",
  "مترجم",
  "اسم المترجم",
  "عدد الصفحات",
  "التصنيف",
  "نبذة",
  "السعر",
];

async function download(rows: string[][], name: string) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  await writeXlsxFile(rows.map((r) => r.map((value) => ({ value, type: String })))).toFile(name);
}

export function Import() {
  const [rows, setRows] = useState<string[][] | null>(null);
  const [name, setName] = useState("");
  const [report, setReport] = useState<any>(null);
  const { busy, run } = useAction();
  const read = (file: File) =>
    run(async () => {
      setReport(null);
      const { readSheet } = await import("read-excel-file/browser");
      const sheet = await readSheet(file).catch(() => {
        throw new Error(tr("تعذرت قراءة الملف. لازم يكون ‎.xlsx", "Could not read the file. Use .xlsx"));
      });
      const cells = sheet.map((row) => row.map((c) => (c === null ? "" : String(c))));
      setName(file.name);
      setRows(cells);
      setReport(await api("POST", "/house/import", { rows: cells, commit: false }));
    });
  return (
    <main>
      <Back />
      <Title
        note={tr(
          "حمّل النموذج، املأه، ثم ارفعه. بنقرأ الصفوف كما هي، ولا نضيف أو نخمّن أي بيانات.",
          "Rows are read exactly as written. Nothing is guessed or added.",
        )}
      >
        {tr("استيراد من Excel", "Import from Excel")}
      </Title>
      <h2>{tr("١. النموذج", "1. Template")}</h2>
      <button className="btn ghost" onClick={() => run(() => download([TEMPLATE], "bookverse-catalogue.xlsx"))}>
        {tr("تحميل نموذج الكتالوج", "Download template")}
      </button>
      <p>
        <small>
          {tr("التصنيفات المقبولة", "Accepted categories")}:{" "}
          {categoryOptions()
            .map(([, n]) => n)
            .join("، ")}
        </small>
      </p>
      <h2>{tr("٢. رفع الملف", "2. Upload")}</h2>
      <label className="btn ghost dashed upload">
        {name || tr("اختر ملف Excel", "Choose an Excel file")}
        <input
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void read(f);
            e.target.value = "";
          }}
        />
      </label>
      {report && (
        <>
          <h2>{tr("٣. نتيجة الفحص", "3. Check")}</h2>
          <div className="figures">
            <div>
              <b className="ok">{num(report.ready)}</b>
              <small>{tr("جاهزة للاستيراد", "Ready")}</small>
            </div>
            <div>
              <b className="bad">{num(report.errors.length)}</b>
              <small>{tr("فيها أخطاء", "With errors")}</small>
            </div>
            <div>
              <b>{num(report.updates)}</b>
              <small>{tr("موجودة وهتتحدّث", "Updates")}</small>
            </div>
          </div>
          {report.errors.map((e: any) => (
            <p key={e.line} className="line bad">
              {tr("صف", "Row")} {num(e.line)}: {e.errors.map((x: string[]) => tr(x[0], x[1])).join("، ")}
            </p>
          ))}
          {report.committed ? (
            <p className="ok">
              <b>{tr("اتحدّث الكتالوج، والكتب ظهرت للقرّاء.", "The catalogue is updated.")}</b>{" "}
              <a href="#/house/catalogue">{tr("افتح الكتالوج", "Open")}</a>
            </p>
          ) : (
            <button
              className="btn"
              disabled={busy || !report.ready}
              onClick={() => run(async () => setReport(await api("POST", "/house/import", { rows, commit: true })))}
            >
              {tr(`استيراد ${num(report.ready)} كتاب`, `Import ${report.ready} books`)}
            </button>
          )}
          {report.errors.length > 0 && (
            <button
              className="btn ghost"
              onClick={() =>
                run(() =>
                  download(
                    [
                      ["الصف", "اسم الكتاب", "المشكلة"],
                      ...report.errors.map((e: any) => [
                        String(e.line),
                        e.title,
                        e.errors.map((x: string[]) => x[0]).join("، "),
                      ]),
                    ],
                    "errors.xlsx",
                  ),
                )
              }
            >
              {tr("تحميل تقرير الأخطاء", "Download error report")}
            </button>
          )}
        </>
      )}
    </main>
  );
}

function Scanner({ onCode, onClose }: { onCode(code: string): void; onClose(): void }) {
  const [code, setCode] = useState("");
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const Detector = (window as any).BarcodeDetector;
  useEffect(() => {
    if (!video || !Detector) return;
    let stream: MediaStream | undefined;
    let timer = 0;
    let closed = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (s) => {
        if (closed) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.srcObject = s;
        await video.play();
        const detector = new Detector({ formats: ["qr_code"] });
        timer = window.setInterval(async () => {
          const [found] = await detector.detect(video).catch(() => []);
          if (found) onCode(found.rawValue);
        }, 500);
      })
      .catch(() => {});
    return () => {
      closed = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [video]);
  return (
    <Sheet title={tr("تسليم بالرمز", "Hand over by code")} onClose={onClose}>
      {Detector && <video ref={setVideo} muted playsInline style={{ width: "100%", borderRadius: ".8rem" }} />}
      <Field
        label={tr("أو اكتب رقم الحجز", "Or type the reservation number")}
        value={code}
        onChange={(v) => setCode(v.toUpperCase())}
        placeholder="R-XXXXXX"
        dir="ltr"
      />
      <button className="btn" onClick={() => onCode(code)}>
        {tr("بحث", "Find")}
      </button>
    </Sheet>
  );
}

export function HouseOrders() {
  const { data, error } = useData<Order[]>("/house/orders");
  const [tab, setTab] = useState("new");
  const [scan, setScan] = useState(false);
  const { busy, run } = useAction();
  const { toast } = useApp();
  const groups: Record<string, string[]> = {
    new: ["new"],
    ready: ["ready"],
    delivered: ["delivered", "received"],
    closed: ["unavailable", "cancelled"],
  };
  const count = (t: string) => data?.filter((o) => groups[t].includes(o.status)).length;
  const move = (id: string, action: string) =>
    run(() => api("POST", `/house/orders/${id}/${action}`), tr("اتحدّث الطلب.", "Updated."));
  const found = (code: string) => {
    const order = data?.find((o) => o.number === code.trim().toUpperCase());
    setScan(false);
    if (!order) return toast(tr("مفيش حجز بالرقم ده.", "No such reservation."));
    if (order.status === "ready") void move(order.id, "delivered");
    else toast(`${order.number}: ${statusName(order.status)}`);
  };
  return (
    <>
      <HouseHeader note={tr("طلبات القرّاء", "Reader reservations")} />
      <main>
      <HouseSwitch />
        <h1>{tr("الطلبات", "Orders")}</h1>
        <Tabs
          tabs={[
            ["new", tr("جديدة", "New"), count("new")],
            ["ready", tr("لم تُسلَّم", "To hand over"), count("ready")],
            ["delivered", tr("تم التسليم", "Delivered"), count("delivered")],
            ["closed", tr("ملغية", "Closed"), count("closed")],
          ]}
          value={tab}
          onChange={setTab}
        />
        {error ? (
          <Problem message={error} />
        ) : !data ? (
          <Skeleton />
        ) : (
          data
            .filter((o) => groups[tab].includes(o.status))
            .map((o) => (
              <div className="post" key={o.id}>
                <div className="line" style={{ border: 0, padding: 0 }}>
                  <span>
                    <b>{o.customer}</b>
                    <small>{when(o.createdAt)}</small>
                  </span>
                  <small dir="ltr">{o.number}</small>
                </div>
                {o.items.map((i) => (
                  <p key={i.bookId}>
                    <b className="book-title">{i.title}</b> × {num(i.qty)}
                  </p>
                ))}
                {o.status === "new" && (
                  <div className="actions">
                    <button className="btn" disabled={busy} onClick={() => move(o.id, "ready")}>
                      {tr("متوفر وجاهز", "Ready")}
                    </button>
                    <button className="btn ghost" disabled={busy} onClick={() => move(o.id, "unavailable")}>
                      {tr("غير متوفر", "Not available")}
                    </button>
                  </div>
                )}
                {o.status === "ready" && (
                  <button className="btn" disabled={busy} onClick={() => move(o.id, "delivered")}>
                    {tr("تم التسليم والدفع", "Handed over and paid")}
                  </button>
                )}
                {(o.status === "delivered" || o.status === "received") && (
                  <small className="ok">
                    {o.status === "received"
                      ? tr("القارئ أكّد الاستلام", "Receipt confirmed")
                      : tr("بانتظار تأكيد القارئ", "Awaiting reader confirmation")}
                  </small>
                )}
              </div>
            ))
        )}
        {data && !count(tab) && <p className="muted center">{tr("مفيش طلبات هنا.", "Nothing here.")}</p>}
        <button className="btn ghost" onClick={() => setScan(true)}>
          {tr("مسح QR للتسليم", "Scan to hand over")}
        </button>
        {scan && <Scanner onCode={found} onClose={() => setScan(false)} />}
      </main>
    </>
  );
}

export function HouseAssistant() {
  const { data: books } = useData<Book[]>("/house/books");
  const { data: stats } = useData("/house/stats");
  const { data: meta } = useData<{ ai: boolean }>("/meta");
  const [bookId, setBookId] = useState("");
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState("");
  const { busy, run } = useAction();
  return (
    <main>
      <Title note={tr("يكتب من بيانات كتالوج دارك وملاحظاتك فقط.", "Writes only from your catalogue and notes.")}>
        {tr("مساعد الدار", "Publisher assistant")}
      </Title>
      <h2>{tr("اكتب نبذة لكتاب", "Draft a blurb")}</h2>
      {meta && !meta.ai ? (
        <p className="box">
          {tr(
            "كتابة النبذة محتاجة تفعيل الذكاء الاصطناعي على الخادم.",
            "Blurb writing needs AI enabled on the server.",
          )}
        </p>
      ) : (
        <>
          <Select
            label={tr("الكتاب", "Book")}
            value={bookId}
            onChange={setBookId}
            empty={tr("اختر", "Choose")}
            options={(books ?? []).map((b) => [b.id, b.title])}
          />
          <Area
            label={tr("نقاط تحب تظهر (اختياري)", "Points to include")}
            value={notes}
            onChange={setNotes}
            max={500}
          />
          <button
            className="btn"
            disabled={busy || !bookId}
            onClick={() => run(async () => setDraft((await api("POST", "/house/assistant", { bookId, notes })).text))}
          >
            {tr("اكتب مسودة", "Draft")}
          </button>
          {draft && (
            <>
              <Area
                label={tr("راجع النص قبل الحفظ", "Review before saving")}
                value={draft}
                onChange={setDraft}
                max={300}
              />
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  run(() => api("PATCH", `/house/books/${bookId}`, { about: draft }), tr("اتحفظت النبذة.", "Saved."))
                }
              >
                {tr("استخدم النص", "Use this text")}
              </button>
            </>
          )}
        </>
      )}
      <h2>{tr("أكثر كتبك بحثاً اليوم", "Your most searched books today")}</h2>
      {stats?.top.length ? (
        stats.top.map((t: any) => (
          <div key={t.title} className="line">
            <span>{t.title}</span>
            <small>{num(t.count)}</small>
          </div>
        ))
      ) : (
        <p className="muted">{tr("لا توجد بيانات كافية بعد.", "Not enough data yet.")}</p>
      )}
    </main>
  );
}

export function BoothProfile() {
  const { data } = useData("/house");
  return (
    <main>
      <Back />
      <Title>{tr("ملف الدار", "Publisher profile")}</Title>
      {!data ? (
        <Skeleton />
      ) : (
        <>
          <HouseDetails house={data} done={() => {}} />
          <h2>{tr("الأجنحة", "Booths")}</h2>
          <Booths house={data} />
          <a className="link" href={`#/publisher/${data.id}`}>
            {tr("شوف صفحتك كما يراها القارئ", "View as a reader")}
          </a>
        </>
      )}
    </main>
  );
}

export function Team() {
  const { data: staff } = useData<any[]>("/house/staff");
  const { data: house } = useData("/house");
  const [form, setForm] = useState<{ boothId: string; permissions: string[] }>({
    boothId: "",
    permissions: ["orders", "availability"],
  });
  const [tab, setTab] = useState("list");
  const [code, setCode] = useState("");
  const { busy, run } = useAction();
  const { toast } = useApp();
  const options = PERMISSIONS.map((p) => [p, permissionNames()[p]] as [string, string]);
  return (
    <main>
      <Back />
      <Title
        note={tr(
          "أنت صاحب الدار، وتحدد ما يقدر كل عامل يعمله. تعديل الصلاحيات يسري فوراً.",
          "You decide what each person can do. Changes apply immediately.",
        )}
      >
        {tr("العاملين وصلاحياتهم", "Staff and permissions")}
      </Title>
      <Tabs
        tabs={[
          ["list", tr("العاملين", "Staff"), staff?.length],
          ["invite", tr("دعوة عامل", "Invite")],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "list" && staff?.map((s) => (
        <details className="box" key={s.id}>
          <summary>
            <b>{s.name}</b> {s.jobTitle && <small>({s.jobTitle})</small>}
            <br />
            <small>{s.email}</small>
          </summary>
          <label>
            {tr("المسمى الوظيفي (اختياري)", "Job title (optional)")}
            <input
              defaultValue={s.jobTitle}
              maxLength={60}
              onBlur={(e) => e.target.value !== (s.jobTitle ?? "") && run(() => api("PATCH", `/house/staff/${s.id}`, { jobTitle: e.target.value }), tr("اتحفظ.", "Saved."))}
            />
          </label>
          <Chips
            options={options}
            selected={s.permissions}
            onToggle={(p) => run(() => api("PATCH", `/house/staff/${s.id}`, { permissions: toggle(s.permissions, p) }))}
          />
          <button
            className="link bad"
            disabled={busy}
            onClick={() =>
              confirm(tr("إزالة العامل من الدار؟", "Remove this person?")) &&
              run(() => api("DELETE", `/house/staff/${s.id}`))
            }
          >
            {tr("إزالة من الدار", "Remove")}
          </button>
        </details>
      ))}
      {tab === "list" && staff && !staff.length && <p className="muted">{tr("مفيش عاملين لسه.", "No staff yet.")}</p>}
      {tab === "invite" && (
        <>
      <Select
        label={tr("الفرع", "Booth")}
        value={form.boothId}
        onChange={(boothId) => setForm({ ...form, boothId })}
        empty={tr("كل الأجنحة", "All booths")}
        options={(house?.booths ?? []).map((b: any) => [b.id, `${b.name}، ${booth(b.hall, b.code)}`])}
      />
      <label>{tr("الصلاحيات", "Permissions")}</label>
      <Chips
        options={options}
        selected={form.permissions}
        onToggle={(p) => setForm({ ...form, permissions: toggle(form.permissions, p) })}
      />
      <button
        className="btn"
        disabled={busy}
        onClick={() => run(async () => setCode((await api("POST", "/house/invites", form)).code))}
      >
        {tr("إنشاء كود دعوة", "Create invite code")}
      </button>
      {code && (
        <div className="box center">
          <small>
            {tr(
              "صالح ٢٤ ساعة ولمرة واحدة. العامل يختار «عامل في دار نشر» عند إنشاء الحساب.",
              "Valid 24 hours, single use.",
            )}
          </small>
          <p className="code">{code}</p>
          <button
            className="btn ghost"
            onClick={() => navigator.clipboard.writeText(code).then(() => toast(tr("اتنسخ.", "Copied.")))}
          >
            {tr("نسخ", "Copy")}
          </button>
        </div>
      )}
        </>
      )}
    </main>
  );
}

export function Offers() {
  const { data: offers } = useData<any[]>("/house/offers");
  const { data: books } = useData<Book[]>("/house/books");
  const [form, setForm] = useState({ bookIds: [] as string[], percent: "20", from: "2027-01-20", to: "2027-02-02" });
  const { busy, run } = useAction();
  const title = (id: string) => books?.find((b) => b.id === id)?.title ?? "";
  return (
    <main>
      <Back />
      <Title>{tr("العروض", "Offers")}</Title>
      {offers?.map((o) => (
        <div key={o.id} className="line">
          <span>
            <b>{num(o.percent)}٪</b>
            <small>
              {o.bookIds.map(title).join("، ")}، {o.from} ← {o.to}
            </small>
          </span>
          <button className="link bad" onClick={() => run(() => api("DELETE", `/house/offers/${o.id}`))}>
            {tr("إنهاء", "End")}
          </button>
        </div>
      ))}
      <h2>{tr("عرض جديد", "New offer")}</h2>
      <Chips
        options={(books ?? []).filter((b) => !b.draft).map((b) => [b.id, b.title])}
        selected={form.bookIds}
        onToggle={(id) => setForm({ ...form, bookIds: toggle(form.bookIds, id) })}
      />
      <Field
        label={tr("نسبة الخصم ٪", "Discount %")}
        type="number"
        min={1}
        max={90}
        value={form.percent}
        onChange={(percent) => setForm({ ...form, percent })}
      />
      <div className="pair">
        <Field label={tr("من", "From")} type="date" value={form.from} onChange={(from) => setForm({ ...form, from })} />
        <Field label={tr("إلى", "To")} type="date" value={form.to} onChange={(to) => setForm({ ...form, to })} />
      </div>
      <button
        className="btn"
        disabled={busy || !form.bookIds.length}
        onClick={() =>
          run(
            async () => {
              await api("POST", "/house/offers", { ...form, percent: Number(form.percent) });
              setForm({ ...form, bookIds: [] });
            },
            tr("اتنشر العرض.", "Published."),
          )
        }
      >
        {tr("نشر العرض", "Publish")}
      </button>
    </main>
  );
}

export function EventForm() {
  const [form, setForm] = useState({ title: "", speaker: "", hall: "1", date: "2027-01-23", time: "17:00", about: "" });
  const set = (k: keyof typeof form) => (v: string) => setForm({ ...form, [k]: v });
  const { busy, run } = useAction();
  return (
    <main>
      <Back />
      <Title note={tr("تراجعها الإدارة قبل ما تظهر.", "Reviewed before it appears.")}>
        {tr("فعالية جديدة", "New event")}
      </Title>
      <Field
        label={tr("عنوان الفعالية", "Title")}
        value={form.title}
        onChange={set("title")}
        placeholder={tr("ندوة القراءة البطيئة", "Slow reading talk")}
      />
      <Field label={tr("المتحدث", "Speaker")} value={form.speaker} onChange={set("speaker")} />
      <div className="pair">
        <Field
          label={tr("اليوم", "Day")}
          type="date"
          min="2027-01-20"
          max="2027-02-02"
          value={form.date}
          onChange={set("date")}
        />
        <Field label={tr("الوقت", "Time")} type="time" value={form.time} onChange={set("time")} />
      </div>
      <Select
        label={tr("الصالة", "Hall")}
        value={form.hall}
        onChange={set("hall")}
        options={["1", "2", "3"].map((h) => [h, hallName(h)])}
      />
      <Area label={tr("وصف قصير", "Short description")} value={form.about} onChange={set("about")} max={400} />
      <button
        className="btn"
        disabled={busy || form.title.trim().length < 3}
        onClick={() =>
          run(
            async () => {
              await api("POST", "/house/events", form);
              go("/house");
            },
            tr("اتبعتت للموافقة.", "Sent for approval."),
          )
        }
      >
        {tr("إرسال للموافقة", "Send for approval")}
      </button>
    </main>
  );
}

function Stock({ book }: { book: { id: string; title: string; stock?: number } }) {
  const { data } = useData<Record<string, { at: number; qty: number }[]>>("/house/sales");
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const { busy, run } = useAction();
  const sales = data?.[book.id] ?? [];
  const sold = sales.reduce((n, s) => n + s.qty, 0);
  return (
    <>
      <button className="chip" onClick={() => setOpen(true)}>
        {book.stock === undefined ? tr("حدّد الكمية", "Set stock") : tr(`باقي ${num(Math.max(0, book.stock - sold))}`, `${Math.max(0, book.stock - sold)} left`)}
      </button>
      {open && (
        <Sheet title={book.title} onClose={() => setOpen(false)}>
          <p>{tr(`اتباع ${num(sold)} نسخة`, `${sold} sold`)}</p>
          {sales.map((s, i) => (
            <div className="line" key={i}>
              <span>{when(s.at)}</span>
              <b>{num(s.qty)}</b>
            </div>
          ))}
          <Field label={tr("إجمالي النسخ اللي جبتها المعرض", "Copies brought to the fair")} type="number" min={0} value={value} onChange={setValue} />
          <button
            className="btn"
            disabled={busy || value === ""}
            onClick={() => run(() => api("PUT", `/house/books/${book.id}/stock`, { stock: Number(value) }), tr("اتحفظت.", "Saved."))}
          >
            {tr("حفظ", "Save")}
          </button>
        </Sheet>
      )}
    </>
  );
}
