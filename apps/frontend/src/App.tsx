import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

type User = {
  id: string;
  name: string;
  email: string;
  role: string;
  emailVerified: boolean;
};

type ApiResponse = {
  data?: { user?: User; accessToken?: string; emailSent?: boolean };
  message?: string;
  error?: { code?: string; message?: string };
};

type Mode = "login" | "register" | "forgot" | "reset" | "account";
const API = "/api/v1/auth";
const TOKEN_KEY = "bookverse_access_token";

async function apiRequest(path: string, body?: unknown, token?: string): Promise<ApiResponse> {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = (await response.json().catch(() => ({}))) as ApiResponse;
  if (!response.ok) throw new Error(result.error?.message ?? "حصل خطأ. حاولي مرة تانية.");
  return result;
}

export default function App() {
  const [mode, setMode] = useState<Mode>("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [code, setCode] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success">("error");
  const [user, setUser] = useState<User | null>(null);
  const [verificationPending, setVerificationPending] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState("");
  const [changeCodeRequested, setChangeCodeRequested] = useState(false);
  const verificationStarted = useRef(false);

  function notify(text: string, type: "error" | "success" = "error") {
    setMessage(text);
    setMessageType(type);
  }

  useEffect(() => {
    let active = true;
    const token = sessionStorage.getItem(TOKEN_KEY);
    const verificationToken = new URLSearchParams(window.location.search).get("token");

    if (verificationToken && !verificationStarted.current) {
      verificationStarted.current = true;
      setBusy(true);
      apiRequest("/verify-email", { token: verificationToken })
        .then((result) => {
          if (!active) return;
          setMode("login");
          notify(result.message ?? "تم تأكيد البريد الإلكتروني. تقدري تسجلي الدخول.", "success");
          window.history.replaceState({}, document.title, window.location.pathname);
        })
        .catch((error: unknown) => {
          if (!active) return;
          notify(error instanceof Error ? error.message : "تعذر تأكيد البريد.");
          window.history.replaceState({}, document.title, window.location.pathname);
        })
        .finally(() => { if (active) setBusy(false); });
      return () => { active = false; };
    }

    if (token) {
      apiRequest("/me", undefined, token)
        .then((result) => {
          if (active && result.data?.user) {
            setUser(result.data.user);
            setMode("account");
          }
        })
        .catch(() => {
          sessionStorage.removeItem(TOKEN_KEY);
          if (active) notify("انتهت الجلسة. سجّلي الدخول مرة تانية.");
        });
    }

    return () => { active = false; };
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setMessage("");
    setPassword("");
    setNewPassword("");
    setCode("");
    setCurrentPassword("");
    setChangeCodeRequested(false);
    setVerificationPending(false);
  }

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const endpoint = mode === "register" ? "/register" : "/login";
      const result = await apiRequest(endpoint, {
        ...(mode === "register" ? { name: name.trim() } : {}),
        email: email.trim().toLowerCase(),
        password,
      });

      if (mode === "register") {
        setVerificationEmail(email.trim().toLowerCase());
        setVerificationPending(true);
        setPassword("");
        notify(result.message ?? "تم إنشاء الحساب. راجعي بريدك لتأكيده.", result.data?.emailSent ? "success" : "error");
        return;
      }

      const accessToken = result.data?.accessToken;
      const loggedInUser = result.data?.user;
      if (!accessToken || !loggedInUser) throw new Error("استجابة تسجيل الدخول غير مكتملة.");
      sessionStorage.setItem(TOKEN_KEY, accessToken);
      setUser(loggedInUser);
      setMode("account");
      notify("تم تسجيل الدخول بنجاح.", "success");
      setPassword("");
    } catch (error) {
      const text = error instanceof Error ? error.message : "تعذر إتمام الطلب.";
      if (text.includes("تأكدي بريدك") || text.includes("تأكيد بريدك")) {
        setVerificationEmail(email.trim().toLowerCase());
        setVerificationPending(true);
      }
      notify(text);
    } finally { setBusy(false); }
  }

  async function resendVerification() {
    setBusy(true);
    try {
      const result = await apiRequest("/send-verification", { email: verificationEmail });
      notify(result.message ?? "لو الحساب محتاج تأكيد، هيوصلك رابط جديد.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر إرسال الرابط."); }
    finally { setBusy(false); }
  }

  async function requestResetCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await apiRequest("/forgot-password", { email: email.trim().toLowerCase() });
      notify(result.message ?? "لو البريد مسجل، هيوصلك كود الاستعادة.", "success");
      setMode("reset");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر طلب الكود."); }
    finally { setBusy(false); }
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await apiRequest("/reset-password", {
        email: email.trim().toLowerCase(), code, newPassword,
      });
      notify(result.message ?? "تم تغيير كلمة المرور. سجّلي الدخول.", "success");
      setPassword("");
      setNewPassword("");
      setCode("");
      setMode("login");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر تغيير كلمة المرور."); }
    finally { setBusy(false); }
  }

  async function requestChangeCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) { logout(); return; }
    setBusy(true);
    try {
      const result = await apiRequest("/change-password/request-code", { currentPassword }, token);
      setChangeCodeRequested(true);
      notify(result.message ?? "تم إرسال كود التحقق إلى بريدك.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر طلب كود التحقق."); }
    finally { setBusy(false); }
  }

  async function confirmChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) { logout(); return; }
    setBusy(true);
    try {
      const result = await apiRequest("/change-password/confirm", {
        currentPassword, newPassword, code,
      }, token);
      sessionStorage.removeItem(TOKEN_KEY);
      setUser(null);
      setCurrentPassword("");
      setNewPassword("");
      setCode("");
      setMode("login");
      setChangeCodeRequested(false);
      notify(result.message ?? "تم تغيير كلمة المرور. سجّلي الدخول من جديد.", "success");
    } catch (error) { notify(error instanceof Error ? error.message : "تعذر تغيير كلمة المرور."); }
    finally { setBusy(false); }
  }

  function logout() {
    sessionStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setMode("login");
    setPassword("");
    setCurrentPassword("");
    setNewPassword("");
    setCode("");
    setMessage("");
  }

  const messageBox = message ? <div className={`form-message ${messageType}`} role="status" aria-live="polite">{message}</div> : null;
  const passwordInput = (value: string, onChange: (value: string) => void, label: string, autoComplete = "new-password") => (
    <label className="field"><span>{label}</span><input type={showPassword ? "text" : "password"} value={value} onChange={(event) => onChange(event.target.value)} minLength={8} maxLength={72} autoComplete={autoComplete} dir="ltr" required /></label>
  );

  return (
    <main className="app-shell" dir="rtl">
      <header className="site-header">
        <a className="wordmark" href="#home">BOOKVERSE<span>®</span></a>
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
          {mode === "account" && user ? (
            <div className="account-view">
              <div className="account-symbol">✓</div>
              <div className="section-eyebrow">BOOKVERSE ACCOUNT</div>
              <h2 id="auth-title">أهلًا، {user.name}</h2>
              <p className="panel-description">تم التحقق من الجلسة بنجاح. مدة جلسة الدخول 30 دقيقة.</p>
              <div className="account-details">
                <div className="detail-row"><span>البريد الإلكتروني</span><strong dir="ltr">{user.email}</strong></div>
                <div className="detail-row"><span>نوع الحساب</span><strong>{user.role}</strong></div>
                <div className="detail-row"><span>حالة البريد</span><strong>{user.emailVerified ? "تم التحقق" : "لم يتم التحقق"}</strong></div>
              </div>
              {!changeCodeRequested ? (
                <form onSubmit={requestChangeCode}>
                  <h3 className="form-subtitle">تغيير كلمة المرور</h3>
                  {passwordInput(currentPassword, setCurrentPassword, "كلمة المرور الحالية", "current-password")}
                  <button className="primary-button" disabled={busy}>{busy ? "جارٍ الإرسال..." : "إرسال كود التحقق"}</button>
                </form>
              ) : (
                <form onSubmit={confirmChangePassword}>
                  <h3 className="form-subtitle">تأكيد كلمة المرور الجديدة</h3>
                  <label className="field"><span>كود التحقق (6 أرقام)</span><input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required /></label>
                  {passwordInput(newPassword, setNewPassword, "كلمة المرور الجديدة")}
                  <button className="primary-button" disabled={busy || code.length !== 6}>{busy ? "جارٍ التأكيد..." : "تأكيد تغيير كلمة المرور"}</button>
                </form>
              )}
              {messageBox}
              <button className="text-button" type="button" onClick={logout}>تسجيل الخروج</button>
            </div>
          ) : verificationPending ? (
            <div className="verification-view">
              <div className="verification-symbol">@</div>
              <div className="section-eyebrow">ONE MORE STEP</div>
              <h2 id="auth-title">تأكدي من بريدك</h2>
              <p className="panel-description">افتحي رسالة BOOKVERSE واضغطي رابط التأكيد. الرابط صالح لمدة دقيقتين.</p>
              <div className="verification-address" dir="ltr">{verificationEmail}</div>
              <button className="primary-button" type="button" onClick={resendVerification} disabled={busy}>{busy ? "جارٍ الإرسال..." : "إعادة إرسال رابط التحقق"}</button>
              <button className="text-button" type="button" onClick={() => switchMode("login")}>العودة لتسجيل الدخول</button>
              {messageBox}
            </div>
          ) : mode === "forgot" ? (
            <>
              <div className="section-eyebrow">ACCOUNT RECOVERY</div>
              <h2 id="auth-title">استعادة كلمة المرور</h2>
              <p className="panel-description">اكتبي البريد المرتبط بحسابك. لو الحساب موجود هيوصلك كود تحقق.</p>
              <form onSubmit={requestResetCode}>
                <label className="field"><span>البريد الإلكتروني</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" dir="ltr" required /></label>
                <button className="primary-button" disabled={busy}>{busy ? "جارٍ الإرسال..." : "إرسال كود الاستعادة"}</button>
              </form>
              {messageBox}
              <button className="text-button" type="button" onClick={() => switchMode("login")}>العودة لتسجيل الدخول</button>
            </>
          ) : mode === "reset" ? (
            <>
              <div className="section-eyebrow">RESET PASSWORD</div>
              <h2 id="auth-title">تعيين كلمة مرور جديدة</h2>
              <p className="panel-description">أدخلي الكود المرسل لبريدك. صلاحيته دقيقتان.</p>
              <form onSubmit={resetPassword}>
                <label className="field"><span>البريد الإلكتروني</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} dir="ltr" required /></label>
                <label className="field"><span>كود التحقق (6 أرقام)</span><input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required /></label>
                {passwordInput(newPassword, setNewPassword, "كلمة المرور الجديدة")}
                <button className="primary-button" disabled={busy || code.length !== 6}>{busy ? "جارٍ الحفظ..." : "تغيير كلمة المرور"}</button>
              </form>
              {messageBox}
              <button className="text-button" type="button" onClick={() => switchMode("forgot")}>طلب كود جديد</button>
            </>
          ) : (
            <>
              <div className="panel-heading"><div><div className="section-eyebrow">YOUR READING JOURNEY</div><h2 id="auth-title">{mode === "register" ? "ابدئي من هنا" : "مرحبًا بعودتك"}</h2><p className="panel-description">{mode === "register" ? "أنشئي حسابك لتكتشفي عالم BOOKVERSE." : "سجّلي الدخول للعودة إلى مساحتك."}</p></div><div className="book-symbol">B.</div></div>
              <div className="auth-tabs" role="tablist" aria-label="نوع العملية">
                <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => switchMode("register")}>حساب جديد</button>
                <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => switchMode("login")}>تسجيل الدخول</button>
              </div>
              <form onSubmit={handleAuth}>
                {mode === "register" && <label className="field"><span>الاسم بالكامل</span><input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} autoComplete="name" required /></label>}
                <label className="field"><span>البريد الإلكتروني</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" dir="ltr" required /></label>
                <label className="field"><span>كلمة المرور</span><div className="password-wrap"><input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} autoComplete={mode === "register" ? "new-password" : "current-password"} dir="ltr" required /><button className="password-toggle" type="button" onClick={() => setShowPassword((v) => !v)}>{showPassword ? "إخفاء" : "إظهار"}</button></div></label>
                <button className="primary-button" disabled={busy}>{busy ? "جارٍ المعالجة..." : mode === "register" ? "إنشاء الحساب" : "تسجيل الدخول"}</button>
              </form>
              {mode === "login" && <button className="text-button" type="button" onClick={() => switchMode("forgot")}>نسيت كلمة المرور؟</button>}
              {messageBox}
              <p className="terms-note">بالمتابعة، أنتِ توافقين على شروط الاستخدام وسياسة الخصوصية.</p>
            </>
          )}
        </section>
      </section>
      <footer className="site-footer"><span>© 2026 BOOKVERSE</span><span>READ · DISCOVER · CONNECT</span></footer>
    </main>
  );
}
