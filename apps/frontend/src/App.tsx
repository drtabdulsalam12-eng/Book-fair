import { useEffect, useState } from "react";
import type { FormEvent } from "react";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  emailVerified: boolean;
};

type ApiResponse = {
  data?: {
    user?: User;
    accessToken?: string;
    verificationRequired?: boolean;
    emailSent?: boolean;
  };
  message?: string;
  error?: { message?: string; code?: string };
};

const API = "/api/v1/auth";

export default function App() {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success">("error");
  const [user, setUser] = useState<User | null>(null);
  const [verificationPending, setVerificationPending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) return;

    let active = true;
    setBusy(true);
    fetch(`${API}/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const result = (await response.json()) as ApiResponse;
        if (!response.ok) throw new Error(result.error?.message ?? "تعذر تأكيد البريد الإلكتروني.");
        if (!active) return;
        setVerified(true);
        setVerificationPending(false);
        setMode("login");
        setMessageType("success");
        setMessage(result.message ?? "تم تأكيد بريدك الإلكتروني. يمكنك تسجيل الدخول الآن.");
        window.history.replaceState({}, document.title, window.location.pathname);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setMessageType("error");
        setMessage(error instanceof Error ? error.message : "تعذر تأكيد البريد الإلكتروني.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });

    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch(`${API}/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(mode === "register" ? { name: name.trim() } : {}),
          email: email.trim().toLowerCase(),
          password,
        }),
      });
      const result = (await response.json()) as ApiResponse;

      if (!response.ok) {
        if (result.error?.code === "EMAIL_NOT_VERIFIED") {
          setVerificationEmail(email.trim().toLowerCase());
          setVerificationPending(true);
        }
        throw new Error(result.error?.message ?? "تعذر إتمام الطلب. حاولي مرة أخرى.");
      }

      if (mode === "register") {
        setVerificationEmail(email.trim().toLowerCase());
        setVerificationPending(true);
        setMessageType(result.data?.emailSent ? "success" : "error");
        setMessage(result.message ?? "تم إنشاء الحساب. تحققي من بريدك الإلكتروني.");
        setPassword("");
        return;
      }

      const loggedInUser = result.data?.user;
      const accessToken = result.data?.accessToken;
      if (!loggedInUser || !accessToken) {
        throw new Error("استجابة الخادم غير مكتملة. حاولي مرة أخرى.");
      }

      sessionStorage.setItem("bookverse_access_token", accessToken);
      setUser(loggedInUser);
      setMessageType("success");
      setMessage("تم تسجيل الدخول بنجاح.");
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "تعذر الاتصال بالخادم.");
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    if (busy || !verificationEmail) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${API}/send-verification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: verificationEmail }),
      });
      const result = (await response.json()) as ApiResponse;
      if (!response.ok) throw new Error(result.error?.message ?? "تعذر إرسال الرابط.");
      setMessageType("success");
      setMessage(result.message ?? "تم إرسال رابط تحقق جديد.");
    } catch (error) {
      setMessageType("error");
      setMessage(error instanceof Error ? error.message : "تعذر إرسال رابط التحقق.");
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setMessage("");
    setPassword("");
    setVerificationPending(false);
  }

  function logout() {
    sessionStorage.removeItem("bookverse_access_token");
    setUser(null);
    setPassword("");
    setMessage("");
  }

  return (
    <main className="app-shell" dir="rtl">
      <header className="site-header">
        <a className="wordmark" href="#home" aria-label="BOOKVERSE الرئيسية">BOOKVERSE<span>®</span></a>
        <div className="header-caption">مساحة تلتقي فيها الحكايات</div>
      </header>

      <section className="auth-layout" id="home">
        <div className="editorial">
          <div className="eyebrow"><span className="eyebrow-line" />عالم من الكتب ينتظرك</div>
          <h1>لكل قراءة<br /><span>حكاية تبدأ.</span></h1>
          <p className="editorial-description">اكتشفي كتبًا جديدة، تعرّفي على كتّابها، واجعلي رحلتك مع القراءة أكثر اتصالًا بالعالم من حولك.</p>
          <div className="editorial-index"><span>01</span><span className="index-divider" /><span>اكتشفي</span><span className="index-dot">·</span><span>اقرئي</span><span className="index-dot">·</span><span>تواصلي</span></div>
        </div>

        <section className="auth-panel" aria-labelledby="auth-title">
          {user ? (
            <div className="account-view">
              <div className="account-symbol" aria-hidden="true">✓</div>
              <div className="section-eyebrow">BOOKVERSE ACCOUNT</div>
              <h2 id="auth-title">أهلًا، {user.name}</h2>
              <p className="panel-description">تم تسجيل دخولك. يمكنك الآن متابعة رحلتك على BOOKVERSE.</p>
              <div className="account-details">
                <div className="detail-row"><span>البريد الإلكتروني</span><strong dir="ltr">{user.email}</strong></div>
                <div className="detail-row"><span>نوع الحساب</span><strong>{user.role}</strong></div>
                <div className="detail-row"><span>حالة البريد</span><strong>{user.emailVerified ? "تم التحقق" : "لم يتم التحقق"}</strong></div>
              </div>
              <button className="primary-button" onClick={logout}>تسجيل الخروج</button>
            </div>
          ) : verificationPending ? (
            <div className="verification-view">
              <div className="verification-symbol" aria-hidden="true">@</div>
              <div className="section-eyebrow">ONE MORE STEP</div>
              <h2 id="auth-title">تأكدي من بريدك</h2>
              <p className="panel-description">أرسلنا رابط التحقق إلى العنوان التالي. افتحي الرسالة واضغطي على رابط التأكيد لتفعيل حسابك.</p>
              <div className="verification-address" dir="ltr">{verificationEmail}</div>
              <p className="verification-hint">صلاحية الرابط دقيقتان فقط. لو انتهت صلاحيته، يمكنك طلب رابط جديد.</p>
              <button className="primary-button" type="button" onClick={resendVerification} disabled={busy}>{busy ? "جارٍ الإرسال..." : "إعادة إرسال رابط التحقق"}</button>
              <button className="text-button" type="button" onClick={() => changeMode("login")}>العودة لتسجيل الدخول</button>
              {message && <div className={`form-message ${messageType}`} role="status" aria-live="polite">{message}</div>}
            </div>
          ) : (
            <>
              <div className="panel-heading">
                <div>
                  <div className="section-eyebrow">YOUR READING JOURNEY</div>
                  <h2 id="auth-title">{mode === "register" ? "ابدئي من هنا" : "مرحبًا بعودتك"}</h2>
                  <p className="panel-description">{mode === "register" ? "أنشئي حسابك لتكتشفي عالم BOOKVERSE." : "سجّلي الدخول للعودة إلى مساحتك."}</p>
                </div>
                <div className="book-symbol" aria-hidden="true">B.</div>
              </div>

              <div className="auth-tabs" role="tablist" aria-label="نوع العملية">
                <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => changeMode("register")}>حساب جديد</button>
                <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => changeMode("login")}>تسجيل الدخول</button>
              </div>

              <form onSubmit={submit}>
                {mode === "register" && <label className="field"><span>الاسم بالكامل</span><input type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="اكتبي اسمك" minLength={2} maxLength={80} autoComplete="name" required /></label>}
                <label className="field"><span>البريد الإلكتروني</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" dir="ltr" required /></label>
                <label className="field">
                  <span>كلمة المرور</span>
                  <div className="password-wrap">
                    <input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8 أحرف على الأقل" minLength={8} maxLength={72} autoComplete={mode === "register" ? "new-password" : "current-password"} dir="ltr" required />
                    <button className="password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}>{showPassword ? "إخفاء" : "إظهار"}</button>
                  </div>
                </label>
                <button className="primary-button" type="submit" disabled={busy}><span>{busy ? "جارٍ المعالجة..." : mode === "register" ? "إنشاء الحساب" : "تسجيل الدخول"}</span><span className="button-arrow" aria-hidden="true">←</span></button>
              </form>

              {message && <div className={`form-message ${messageType}`} role="status" aria-live="polite">{message}</div>}
              <p className="terms-note">بالمتابعة، أنتِ توافقين على شروط الاستخدام وسياسة الخصوصية.</p>
            </>
          )}
        </section>
      </section>

      <footer className="site-footer"><span>© 2026 BOOKVERSE</span><span>READ · DISCOVER · CONNECT</span></footer>
    </main>
  );
}
