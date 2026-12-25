import { useEffect, useState, type FormEvent } from "react";
import { api, apiAvailable, errorText, session } from "../api";
import { Field, Notice } from "../components/ui";
import { go } from "../router";
import type { User } from "../types";

type Note = { text: string; ok: boolean } | null;
const INTENT = "bookverse_publisher_application_intent";

/** Shared submit handling: busy flag and server message. */
function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Note>(null);
  const submit = (work: () => Promise<string | void>) => async (event?: FormEvent) => {
    event?.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const text = await work();
      if (text) setNotice({ text, ok: true });
    } catch (e) {
      setNotice({ text: errorText(e), ok: false });
    } finally {
      setBusy(false);
    }
  };
  return { busy, notice, submit };
}

function Frame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="form-page">
      <h1>{title}</h1>
      {!apiAvailable && (
        <p className="notice bad">الحسابات غير مفعّلة في هذه النسخة المنشورة لأن الخادم لم يُربط بعد.</p>
      )}
      <fieldset disabled={!apiAvailable}>{children}</fieldset>
    </section>
  );
}

const email = {
  type: "email",
  name: "email",
  dir: "ltr",
  autoComplete: "email",
  required: true,
  maxLength: 254,
} as const;
const newPassword = {
  type: "password",
  dir: "ltr",
  autoComplete: "new-password",
  required: true,
  minLength: 8,
  maxLength: 72,
} as const;
const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const { busy, notice, submit } = useSubmit();
  const login = (e: FormEvent<HTMLFormElement>) => {
    const form = new FormData(e.currentTarget);
    void submit(async () => {
      const r = await api<{ data: { user: User; accessToken: string } }>("/auth/login", "POST", {
        email: value(form, "email"),
        password: String(form.get("password")),
      });
      session.set(r.data.accessToken);
      onLogin(r.data.user);
      const applying = localStorage.getItem(INTENT) === "1";
      localStorage.removeItem(INTENT);
      go(applying ? "/publisher" : "/");
    })(e);
  };
  return (
    <Frame title="تسجيل الدخول">
      <form onSubmit={login}>
        <Field label="البريد الإلكتروني" {...email} />
        <Field
          label="كلمة المرور"
          name="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          required
          maxLength={72}
        />
        <button className="primary" disabled={busy}>
          {busy ? "جارٍ الدخول…" : "دخول"}
        </button>
      </form>
      <Notice notice={notice} />
      <p className="alt">
        <a href="#/forgot">نسيت كلمة المرور؟</a>
        <a href="#/register">حساب جديد</a>
      </p>
    </Frame>
  );
}

const kinds = [
  ["reader", "قارئ", "تحفظ أمنياتك ورفوفك وتطلب الكتب."],
  ["author", "كاتب", "لك ملف أدبي وتنشر اقتباسات من كتبك."],
  ["publisher", "دار نشر", "تنشئ حسابًا ثم ترسل طلب اعتماد الدار."],
] as const;

export function Register() {
  const { busy, notice, submit } = useSubmit();
  const [kind, setKind] = useState<"reader" | "author" | "publisher">("reader");
  const [sentTo, setSentTo] = useState("");

  const register = (e: FormEvent<HTMLFormElement>) => {
    const form = new FormData(e.currentTarget);
    void submit(async () => {
      const address = value(form, "email").toLowerCase();
      const r = await api("/auth/register", "POST", {
        name: value(form, "name"),
        email: address,
        password: String(form.get("password")),
        role: kind === "author" ? "author" : "reader",
        ...(kind === "author" && {
          authorProfile: {
            penName: value(form, "penName"),
            bio: value(form, "bio"),
            genres: value(form, "genres")
              .split(/[,،]/)
              .map((g) => g.trim())
              .filter(Boolean),
          },
        }),
      });
      if (kind === "publisher") localStorage.setItem(INTENT, "1");
      setSentTo(address);
      return r.message;
    })(e);
  };

  if (sentTo)
    return (
      <Frame title="راجع بريدك">
        <p>
          أرسلنا رابط التأكيد إلى <bdi>{sentTo}</bdi>. الرابط صالح ٣٠ دقيقة.
        </p>
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            void submit(
              async () => (await api("/auth/send-verification", "POST", { email: sentTo })).message,
            )()
          }
        >
          إرسال الرابط مرة أخرى
        </button>
        <Notice notice={notice} />
        <p className="alt">
          <a href="#/login">تسجيل الدخول</a>
        </p>
      </Frame>
    );

  return (
    <Frame title="حساب جديد">
      <form onSubmit={register}>
        <fieldset className="choices">
          <legend>نوع الحساب</legend>
          {kinds.map(([id, name, about]) => (
            <label key={id}>
              <input type="radio" name="kind" checked={kind === id} onChange={() => setKind(id)} />
              <b>{name}</b>
              <small>{about}</small>
            </label>
          ))}
        </fieldset>
        <Field label="الاسم" name="name" autoComplete="name" required minLength={2} maxLength={80} />
        {kind === "author" && (
          <>
            <Field label="الاسم الأدبي (اختياري)" name="penName" maxLength={80} />
            <label className="field">
              <span>نبذة (اختياري)</span>
              <textarea name="bio" maxLength={500} rows={3} />
            </label>
            <Field label="مجالات الكتابة" name="genres" maxLength={160} hint="افصل بينها بفاصلة" />
          </>
        )}
        <Field label="البريد الإلكتروني" {...email} />
        <Field label="كلمة المرور" name="password" {...newPassword} hint="٨ أحرف على الأقل" />
        <button className="primary" disabled={busy}>
          {busy ? "جارٍ إنشاء الحساب…" : "إنشاء الحساب"}
        </button>
        <p className="quiet">
          بإنشاء الحساب فأنت توافق على <a href="#/privacy">سياسة الخصوصية</a>.
        </p>
      </form>
      <Notice notice={notice} />
      <p className="alt">
        <a href="#/login">عندي حساب بالفعل</a>
      </p>
    </Frame>
  );
}

export function Forgot() {
  const { busy, notice, submit } = useSubmit();
  const [address, setAddress] = useState("");
  const [sent, setSent] = useState(false);

  const request = (e: FormEvent<HTMLFormElement>) =>
    void submit(async () => {
      const r = await api("/auth/forgot-password", "POST", { email: address });
      setSent(true);
      return r.message;
    })(e);

  const reset = (e: FormEvent<HTMLFormElement>) => {
    const form = new FormData(e.currentTarget);
    void submit(async () => {
      const r = await api("/auth/reset-password", "POST", {
        email: address,
        code: value(form, "code"),
        newPassword: String(form.get("newPassword")),
      });
      return r.message;
    })(e);
  };

  return (
    <Frame title="استعادة كلمة المرور">
      {!sent ? (
        <form onSubmit={request}>
          <Field
            label="البريد الإلكتروني"
            {...email}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <button className="primary" disabled={busy}>
            أرسل الكود
          </button>
        </form>
      ) : (
        <form onSubmit={reset}>
          <Field
            label="الكود المرسل إلى بريدك"
            name="code"
            inputMode="numeric"
            dir="ltr"
            autoComplete="one-time-code"
            required
            pattern="[0-9]{6}"
            maxLength={6}
          />
          <Field label="كلمة المرور الجديدة" name="newPassword" {...newPassword} />
          <button className="primary" disabled={busy}>
            تغيير كلمة المرور
          </button>
        </form>
      )}
      <Notice notice={notice} />
      <p className="alt">
        <a href="#/login">العودة للدخول</a>
      </p>
    </Frame>
  );
}

const verified = new Map<string, Promise<{ message?: string }>>();

export function VerifyEmail({ token }: { token: string }) {
  const [notice, setNotice] = useState<Note>(null);
  useEffect(() => {
    // The link works once, so the request is cached against React's double effect in development.
    const request = verified.get(token) ?? api("/auth/verify-email", "POST", { token });
    verified.set(token, request);
    request
      .then((r) => setNotice({ text: r.message ?? "تم تأكيد البريد.", ok: true }))
      .catch((e) => setNotice({ text: errorText(e), ok: false }));
  }, [token]);
  return (
    <Frame title="تأكيد البريد">
      {notice ? (
        <Notice notice={notice} />
      ) : (
        <p className="quiet" role="status">
          جارٍ التأكيد…
        </p>
      )}
      <p className="alt">
        <a href="#/login">تسجيل الدخول</a>
      </p>
    </Frame>
  );
}

export function AcceptInvite({ token }: { token: string }) {
  const { busy, notice, submit } = useSubmit();
  const accept = (e: FormEvent<HTMLFormElement>) => {
    const form = new FormData(e.currentTarget);
    void submit(
      async () =>
        (await api("/publishers/employees/accept", "POST", { token, password: String(form.get("password")) }))
          .message,
    )(e);
  };
  return (
    <Frame title="قبول دعوة دار النشر">
      <p>اختر كلمة مرور لحسابك، ثم أكّد بريدك من الرسالة التي ستصلك.</p>
      <form onSubmit={accept}>
        <Field label="كلمة المرور" name="password" {...newPassword} />
        <button className="primary" disabled={busy || token.length !== 64}>
          قبول الدعوة
        </button>
      </form>
      {token.length !== 64 && <p className="notice bad">رابط الدعوة ناقص. انسخه كاملًا من البريد.</p>}
      <Notice notice={notice} />
    </Frame>
  );
}
