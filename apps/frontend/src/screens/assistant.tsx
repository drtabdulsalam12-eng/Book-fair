import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { go, useApp, type BookView } from "../lib/app";
import { lang, num, tr } from "../lib/i18n";
import { Icon } from "../ui/icons";
import { BookRow, Field, Title, Tabs, Skeleton } from "../ui/kit";
import { Heart } from "./fair";

type Both = { ar: string; en: string };
type Turn = { from: "me" | "bot"; text: string; books?: BookView[]; chips?: Both[] };
// The conversation lasts until the tab is closed, one per account.
let chat: { owner: string; turns: Turn[]; context?: unknown } = { owner: "", turns: [] };

/** Writes a reply out a few words at a time. */
function Typed({ text, live, onStep }: { text: string; live: boolean; onStep(): void }) {
  const all = text.split(" ");
  const [shown, setShown] = useState(live && !matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : all.length);
  useEffect(() => {
    onStep();
    if (shown >= all.length) return;
    const timer = setTimeout(() => setShown(shown + 1), 45);
    return () => clearTimeout(timer);
  }, [shown]);
  return <p aria-label={text}>{all.slice(0, shown).join(" ")}</p>;
}

export function Assistant({ scanFirst = false }: { scanFirst?: boolean }) {
  const [tab, setTab] = useState(scanFirst ? "scan" : "ask");
  const tabs = (
    <Tabs
      tabs={[
        ["ask", tr("اسأل", "Ask")],
        ["scan", tr("امسح غلاف", "Scan a cover")],
      ]}
      value={tab}
      onChange={setTab}
    />
  );
  return tab === "scan" ? <Scan tabs={tabs} /> : <Chat tabs={tabs} />;
}

function Chat({ tabs }: { tabs: ReactNode }) {
  const { me } = useApp();
  if (chat.owner !== me?.email) chat = { owner: me?.email ?? "", turns: [] };
  const [turns, setTurns] = useState(chat.turns);
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState(false);
  const fresh = useRef(-1);
  const end = useRef<HTMLDivElement>(null);
  // Braces matter: newer browsers return a promise here, and an effect must not return it.
  const follow = () => {
    end.current?.scrollIntoView({ block: "end" });
  };
  const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  const push = (turn: Turn) => {
    chat.turns = [...chat.turns, turn].slice(-40);
    setTurns(chat.turns);
  };
  useEffect(follow, [turns.length, waiting]);

  const send = async (message: string) => {
    if (waiting || !message.trim()) return;
    if (!me) return go("/login");
    setText("");
    push({ from: "me", text: message.trim() });
    setWaiting(true);
    try {
      const started = Date.now();
      const answer = await api("POST", "/assistant", { message: message.trim(), context: chat.context });
      // A short pause, so the reply does not land before the question has been read.
      await new Promise((ok) => setTimeout(ok, Math.max(0, 600 - (Date.now() - started))));
      chat.context = answer.context;
      // Arabic digits for numbers in the sentence; booth codes such as A07 stay as printed on the signs.
      const reply = tr(answer.reply.ar.replace(/(?<![A-Za-z0-9])\d+/g, (n: string) => num(Number(n))), answer.reply.en);
      fresh.current = chat.turns.length;
      push({ from: "bot", text: reply, books: answer.books, chips: answer.chips });
      if (JSON.parse(localStorage.getItem("bv.access") ?? "{}").voice && "speechSynthesis" in window) {
        const say = new SpeechSynthesisUtterance(reply);
        say.lang = lang === "ar" ? "ar-EG" : "en-GB";
        speechSynthesis.speak(say);
      }
    } catch (error) {
      push({ from: "bot", text: (error as Error).message });
    } finally {
      setWaiting(false);
    }
  };
  const listen = () => {
    const recognition = new Recognition();
    recognition.lang = lang === "ar" ? "ar-EG" : "en-GB";
    recognition.onresult = (e: any) => void send(e.results[0][0].transcript);
    recognition.start();
  };
  const chips: Both[] = turns.length
    ? (turns[turns.length - 1].chips ?? [])
    : [
        { ar: "رشحلي رواية", en: "Recommend a novel" },
        { ar: "محتار أقرا إيه", en: "Suggest anything" },
        { ar: "كتب فلسفة من ٥٠ لـ ١٠٠ صفحة", en: "Philosophy books from 50 to 100 pages" },
      ];
  return (
    <main className="chat">
      {tabs}
      <div className="line">
        <span>
          <h1>{tr("المساعد", "Assistant")}</h1>
          <small>{tr("ردود آلية من كتب دور المعرض", "Automated replies from the fair catalogue")}</small>
        </span>
        {turns.length > 0 && (
          <button
            className="link"
            onClick={() => {
              chat = { owner: chat.owner, turns: [] };
              setTurns([]);
            }}
          >
            {tr("محادثة جديدة", "New chat")}
          </button>
        )}
      </div>
      <div className="talk" role="log" aria-live="polite">
        <div className="bubble bot">
          <p>{tr(`أهلاً ${me?.name.split(" ")[0] ?? ""}! احكيلي نفسك تقرا إيه.`, `Hi ${me?.name.split(" ")[0] ?? ""}! Tell me what you feel like reading.`)}</p>
        </div>
        {turns.map((t, i) => (
          <div key={i} className={`bubble ${t.from}`}>
            {t.from === "bot" ? <Typed text={t.text} live={i === fresh.current} onStep={follow} /> : <p>{t.text}</p>}
            {t.books?.map((b) => <BookRow key={b.id} book={b} action={<Heart bookId={b.id} />} />)}
          </div>
        ))}
        {waiting && (
          <div className="bubble bot typing" aria-label={tr("بيكتب", "Typing")}>
            <i />
            <i />
            <i />
          </div>
        )}
      </div>
      <div ref={end} className="end" />
      <div className="composer">
        <div className="chips scroll">
          {chips.map((c) => (
            <button key={c.ar} className="chip" onClick={() => void send(tr(c.ar, c.en))}>
              {tr(c.ar, c.en)}
            </button>
          ))}
        </div>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            void send(text);
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={tr("اكتب رسالتك", "Write a message")}
            maxLength={300}
            enterKeyHint="send"
            aria-label={tr("رسالتك", "Your message")}
          />
          {Recognition && (
            <button type="button" className="iconbtn" onClick={listen} aria-label={tr("اتكلم", "Speak")}>
              <Icon name="mic" />
            </button>
          )}
          <button className="iconbtn" disabled={waiting} aria-label={tr("إرسال", "Send")}>
            <Icon name="back" />
          </button>
        </form>
      </div>
    </main>
  );
}

/** The photo never leaves the device: it is read here, and only the words are matched with the catalogue. */
async function readCover(image: HTMLCanvasElement) {
  const { createWorker } = await import("tesseract.js");
  const base = new URL(`${import.meta.env.BASE_URL}ocr`, location.href).href;
  const worker = await createWorker(["ara", "eng"], 1, {
    workerPath: `${base}/worker.min.js`,
    corePath: base,
    langPath: base,
    workerBlobURL: false,
  });
  try {
    return (await worker.recognize(image)).data.text;
  } finally {
    await worker.terminate();
  }
}

function Scan({ tabs }: { tabs: ReactNode }) {
  const { me } = useApp();
  const [books, setBooks] = useState<BookView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [name, setName] = useState("");
  // Publishers and permitted staff can turn a cover into a new catalogue entry.
  const canAdd = me?.role === "publisher_owner" || (me?.role === "publisher_staff" && me.permissions.includes("books" as never));
  const [lines, setLines] = useState<string[]>([]);
  const [draft, setDraft] = useState({ title: "", author: "" });
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const read = async (file: File) => {
    setBusy(true);
    setFailed(false);
    setBooks(null);
    setLines([]);
    try {
      const image = await createImageBitmap(file);
      const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
      const canvas = Object.assign(document.createElement("canvas"), {
        width: image.width * scale,
        height: image.height * scale,
      });
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const text = (await readCover(canvas)).slice(0, 3000);
      const found = text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.replace(/[^\p{L}]/gu, "").length > 1);
      setLines([...new Set(found)].slice(0, 12));
      setDraft({ title: found[0] ?? "", author: found[1] ?? "" });
      setBooks((await api("POST", "/assistant/cover", { text })).books);
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main>
      {tabs}
      <Title note={tr("صوّر الغلاف ونعرّفك الكتاب ومكانه.", "Photograph a cover to find the book.")}>
        {tr("امسح الغلاف", "Scan a cover")}
      </Title>
      {me ? (
        <>
          <input
            ref={input}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => {
              if (e.target.files?.[0]) void read(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <button className="btn" disabled={busy} onClick={() => input.current?.click()}>
            <Icon name="camera" /> {busy ? tr("بنقرا الغلاف…", "Reading…") : tr("افتح الكاميرا", "Open camera")}
          </button>
          {busy && <Skeleton />}
          <p>
            <small>
              {tr(
                "الصورة بتتقري على جهازك ومش بتتبعت. أول مرة بتاخد وقت أطول. الخطوط المزخرفة ممكن ما تتقريش.",
                "The photo is read on your device and is not sent. The first time takes longer. Decorative lettering may not be read.",
              )}
            </small>
          </p>
        </>
      ) : (
        <p className="box">{tr("سجّل الدخول لاستخدام الكاميرا.", "Sign in to use the camera.")}</p>
      )}
      {failed && <p>{tr("ما قدرناش نقرا الصورة. اكتب اسم الكتاب.", "The photo could not be read. Type the title.")}</p>}
      {books && canAdd && (
        <section className="box">
          <h2>{tr("أضفه لكتبك", "Add it to your books")}</h2>
          <p>
            <small>
              {tr(
                "دي الكلمات اللي اتقرت من الغلاف. اختار وصحّح، وباقي البيانات تكتبها في الخطوة الجاية.",
                "These are the words read from the cover. Choose and correct them; the rest comes next.",
              )}
            </small>
          </p>
          {(["title", "author"] as const).map((key) => (
            <div key={key}>
              <Field
                label={key === "title" ? tr("اسم الكتاب", "Title") : tr("اسم المؤلف", "Author")}
                value={draft[key]}
                onChange={(v) => setDraft({ ...draft, [key]: v })}
              />
              <div className="chips scroll">
                {lines.map((line) => (
                  <button type="button" key={line} className="chip" onClick={() => setDraft({ ...draft, [key]: line })}>
                    {line}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <button
            className="btn"
            onClick={() => {
              sessionStorage.setItem("bv.scanned", JSON.stringify(draft));
              go("/house/book/new");
            }}
          >
            {tr("كمّل بيانات الكتاب", "Continue with the book details")}
          </button>
        </section>
      )}
      {books &&
        (books.length ? (
          books.map((b) => <BookRow key={b.id} book={b} />)
        ) : (
          <p>
            {canAdd
              ? tr("الكتاب ده مش متسجل في كتب المعرض لسه.", "This book is not in the fair catalogue yet.")
              : tr("مش لاقيين الغلاف ده في كتب المعرض. جرّب صورة أوضح أو اكتب الاسم.", "No match. Try a clearer photo or type the title.")}
          </p>
        ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) go(`/search?q=${encodeURIComponent(name.trim())}`);
        }}
      >
        <div className="search">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={tr("اكتب اسم الكتاب", "Type the title")}
          />
          <button className="iconbtn" aria-label={tr("ابحث", "Search")}>
            <Icon name="search" />
          </button>
        </div>
      </form>
    </main>
  );
}
