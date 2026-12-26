import { useRef, useState } from "react";
import { api, fileToBase64 } from "../lib/api";
import { go, useAction, useApp, useData, type BookView } from "../lib/app";
import { lang, num, tr } from "../lib/i18n";
import { Icon } from "../ui/icons";
import { Back, BookRow, Title } from "../ui/kit";
import { Heart } from "./fair";

type Turn = { question: string; count: number; books: BookView[]; query: string };
let history: Turn[] = [];

export function Assistant() {
  const { me } = useApp();
  const { data: meta } = useData<{ ai: boolean }>("/meta");
  const [turns, setTurns] = useState(history);
  const [text, setText] = useState("");
  const { busy, run } = useAction();
  const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  const ask = (question: string) => {
    if (!me) return go("/login");
    void run(async () => {
      const answer = await api("POST", "/assistant", { question });
      const params = new URLSearchParams(
        Object.entries(answer.filters)
          .filter(([, v]) => v)
          .map(([k, v]) => [k, String(v)]),
      );
      if (JSON.parse(localStorage.getItem("bv.access") ?? "{}").voice && "speechSynthesis" in window) {
        const say = new SpeechSynthesisUtterance(
          answer.count
            ? tr(`لقيت ${answer.count} كتب. `, `Found ${answer.count} books. `) + answer.books.slice(0, 3).map((b: { title: string }) => b.title).join("، ")
            : tr("مفيش كتب بالمواصفات دي.", "No matching books."),
        );
        say.lang = lang === "ar" ? "ar-EG" : "en-GB";
        speechSynthesis.speak(say);
      }
      history = [...history, { question, count: answer.count, books: answer.books, query: String(params) }].slice(-10);
      setTurns(history);
      setText("");
    });
  };
  const listen = () => {
    const recognition = new Recognition();
    recognition.lang = lang === "ar" ? "ar-EG" : "en-GB";
    recognition.onresult = (e: any) => ask(e.results[0][0].transcript);
    recognition.start();
  };
  return (
    <main>
      <Title note={tr("يجاوب من كتب الدور المشاركة فقط.", "Answers only from participating publishers' books.")}>
        {tr("المساعد", "Assistant")}
      </Title>
      {meta && !meta.ai && (
        <p>
          <small>
            {tr(
              "يعمل الآن بمطابقة الكلمات. الفهم بالذكاء الاصطناعي يحتاج تفعيله على الخادم.",
              "Running on keyword matching. AI understanding needs to be enabled on the server.",
            )}
          </small>
        </p>
      )}
      {turns.map((t, i) => (
        <div key={i}>
          <p>
            <small>{tr("أنت", "You")}</small>
            <br />
            <b>{t.question}</b>
          </p>
          <p>
            {t.count
              ? tr(`لقيت ${num(t.count)} كتب في المعرض تناسب طلبك:`, `Found ${t.count} matching books:`)
              : tr(
                  "مفيش كتب بالمواصفات دي في كتالوج المعرض. جرّب تغيّر التصنيف أو عدد الصفحات.",
                  "Nothing in the fair catalogue matches. Try another category or length.",
                )}
          </p>
          {t.books.map((b) => (
            <BookRow key={b.id} book={b} action={<Heart bookId={b.id} />} />
          ))}
          {t.count > t.books.length && (
            <a className="link" href={`#/search?${t.query}`}>
              {tr("عرض كل النتائج", "All results")}
            </a>
          )}
        </div>
      ))}
      <div className="chips">
        {[
          tr("كتب فلسفة من ٥٠ لـ ١٠٠ صفحة", "philosophy books from 50 to 100 pages"),
          tr("رواية بالعربي", "Arabic novel"),
        ].map((s) => (
          <button key={s} className="chip" onClick={() => ask(s)}>
            {s}
          </button>
        ))}
        <a className="chip" href="#/scan">
          {tr("بالكاميرا", "Camera")}
        </a>
      </div>
      <form
        className="actions"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) ask(text.trim());
        }}
      >
        <div className="search">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={tr("اكتب ما تبحث عنه", "What are you looking for?")}
            maxLength={300}
            aria-label={tr("سؤالك", "Your question")}
          />
          {Recognition && (
            <button type="button" className="iconbtn" onClick={listen} aria-label={tr("اسأل بصوتك", "Ask by voice")}>
              <Icon name="mic" />
            </button>
          )}
          <button className="iconbtn" disabled={busy} aria-label={tr("إرسال", "Send")}>
            <Icon name="back" />
          </button>
        </div>
      </form>
    </main>
  );
}

export function Scan() {
  const { me } = useApp();
  const { data: meta } = useData<{ ai: boolean }>("/meta");
  const [result, setResult] = useState<{ title: string; books: BookView[] } | null>(null);
  const [name, setName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const read = (file: File) =>
    run(async () => {
      // Shrink the photo before sending it.
      const image = await createImageBitmap(file);
      const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
      const canvas = Object.assign(document.createElement("canvas"), {
        width: image.width * scale,
        height: image.height * scale,
      });
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), "image/jpeg", 0.8));
      setResult(await api("POST", "/assistant/cover", { image: await fileToBase64(blob), type: "image/jpeg" }));
    });
  return (
    <main>
      <Back />
      <Title note={tr("صوّر الغلاف ونعرّفك الكتاب ومكانه.", "Photograph a cover to find the book.")}>
        {tr("امسح الغلاف", "Scan a cover")}
      </Title>
      {meta?.ai && me ? (
        <>
          <input
            ref={input}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => e.target.files?.[0] && read(e.target.files[0])}
          />
          <button className="btn" disabled={busy} onClick={() => input.current?.click()}>
            <Icon name="camera" /> {busy ? tr("بنقرا الغلاف…", "Reading…") : tr("افتح الكاميرا", "Open camera")}
          </button>
        </>
      ) : (
        <p className="box">
          {!me
            ? tr("سجّل الدخول لاستخدام الكاميرا.", "Sign in to use the camera.")
            : tr(
                "قراءة الغلاف محتاجة تفعيل الذكاء الاصطناعي على الخادم. اكتب اسم الكتاب بدلاً من ذلك.",
                "Cover reading needs AI on the server. Type the title instead.",
              )}
        </p>
      )}
      {result &&
        (result.books.length ? (
          result.books.map((b) => <BookRow key={b.id} book={b} />)
        ) : (
          <p>
            {tr(
              `قرأنا «${result.title || "؟"}» ومش لاقيينه في المعرض.`,
              `Read "${result.title || "?"}", not found at the fair.`,
            )}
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
