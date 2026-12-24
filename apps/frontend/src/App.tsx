
import { useState } from "react";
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
    user: User;
    accessToken?: string;
  };
  error?: {
    message?: string;
  };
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) return;

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch(`${API}/${mode}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...(mode === "register" ? { name: name.trim() } : {}),
          email: email.trim(),
          password,
        }),
      });

      const result = (await response.json()) as ApiResponse;

      if (!response.ok || !result.data?.user) {
        throw new Error(
          result.error?.message ?? "تعذر إتمام الطلب. حاولي مرة أخرى."
        );
      }

      if (result.data.accessToken) {
        sessionStorage.setItem(
          "bookverse_access_token",
          result.data.accessToken
        );
      }

      setUser(result.data.user);
      setMessageType("success");
      setMessage(
        mode === "register"
          ? "تم إنشاء حسابك بنجاح."
          : "تم تسجيل الدخول بنجاح."
      );
    } catch (error) {
      setMessageType("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "تعذر الاتصال بالخادم. تحققي من اتصالك بالإنترنت."
      );
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setMessage("");
    setPassword("");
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
        <a className="wordmark" href="#home" aria-label="BOOKVERSE الرئيسية">
          BOOKVERSE<span>®</span>
        </a>

        <div className="header-caption">
          مساحة تلتقي فيها الحكايات
        </div>
      </header>

      <section className="auth-layout" id="home">
        <div className="editorial">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            عالم من الكتب ينتظرك
          </div>

          <h1>
            لكل قراءة
            <br />
            <span>حكاية تبدأ.</span>
          </h1>

          <p className="editorial-description">
            اكتشفي كتبًا جديدة، تعرّفي على كتّابها،
            واجعلي رحلتك مع القراءة أكثر اتصالًا بالعالم من حولك.
          </p>

          <div className="editorial-index">
            <span>01</span>
            <span className="index-divider" />
            <span>اكتشفي</span>
            <span className="index-dot">·</span>
            <span>اقرئي</span>
            <span className="index-dot">·</span>
            <span>تواصلي</span>
          </div>
        </div>

        <section className="auth-panel" aria-labelledby="auth-title">
          {user ? (
            <div className="account-view">
              <div className="account-symbol" aria-hidden="true">
                ✓
              </div>

              <div className="section-eyebrow">BOOKVERSE ACCOUNT</div>

              <h2 id="auth-title">أهلًا، {user.name}</h2>

              <p className="panel-description">
                تم تسجيل دخولك. يمكنك الآن متابعة رحلتك على BOOKVERSE.
              </p>

              <div className="account-details">
                <div className="detail-row">
                  <span>البريد الإلكتروني</span>
                  <strong dir="ltr">{user.email}</strong>
                </div>

                <div className="detail-row">
                  <span>نوع الحساب</span>
                  <strong>{user.role}</strong>
                </div>

                <div className="detail-row">
                  <span>حالة البريد</span>
                  <strong>
                    {user.emailVerified ? "تم التحقق" : "لم يتم التحقق"}
                  </strong>
                </div>
              </div>

              <button className="primary-button" onClick={logout}>
                تسجيل الخروج
              </button>
            </div>
          ) : (
            <>
              <div className="panel-heading">
                <div>
                  <div className="section-eyebrow">
                    YOUR READING JOURNEY
                  </div>

                  <h2 id="auth-title">
                    {mode === "register" ? "ابدئي من هنا" : "مرحبًا بعودتك"}
                  </h2>

                  <p className="panel-description">
                    {mode === "register"
                      ? "أنشئي حسابك لتكتشفي عالم BOOKVERSE."
                      : "سجّلي الدخول للعودة إلى مساحتك."}
                  </p>
                </div>

                <div className="book-symbol" aria-hidden="true">
                  B.
                </div>
              </div>

              <div className="auth-tabs" role="tablist" aria-label="نوع العملية">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "register"}
                  className={mode === "register" ? "active" : ""}
                  onClick={() => changeMode("register")}
                >
                  حساب جديد
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "login"}
                  className={mode === "login" ? "active" : ""}
                  onClick={() => changeMode("login")}
                >
                  تسجيل الدخول
                </button>
              </div>

              <form onSubmit={submit}>
                {mode === "register" && (
                  <label className="field">
                    <span>الاسم بالكامل</span>

                    <input
                      type="text"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="اكتبي اسمك"
                      minLength={2}
                      maxLength={80}
                      autoComplete="name"
                      required
                    />
                  </label>
                )}

                <label className="field">
                  <span>البريد الإلكتروني</span>

                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                    dir="ltr"
                    required
                  />
                </label>

                <label className="field">
                  <span>كلمة المرور</span>

                  <div className="password-wrap">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="8 أحرف على الأقل"
                      minLength={8}
                      maxLength={72}
                      autoComplete={
                        mode === "register"
                          ? "new-password"
                          : "current-password"
                      }
                      dir="ltr"
                      required
                    />

                    <button
                      className="password-toggle"
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={
                        showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"
                      }
                    >
                      {showPassword ? "إخفاء" : "إظهار"}
                    </button>
                  </div>
                </label>

                <button className="primary-button" type="submit" disabled={busy}>
                  <span>
                    {busy
                      ? "جارٍ المعالجة..."
                      : mode === "register"
                        ? "إنشاء الحساب"
                        : "تسجيل الدخول"}
                  </span>

                  <span className="button-arrow" aria-hidden="true">
                    ←
                  </span>
                </button>
              </form>

              {message && (
                <div
                  className={`form-message ${messageType}`}
                  role="status"
                  aria-live="polite"
                >
                  {message}
                </div>
              )}

              <p className="terms-note">
                بالمتابعة، أنتِ توافقين على شروط الاستخدام وسياسة الخصوصية.
              </p>
            </>
          )}
        </section>
      </section>

      <footer className="site-footer">
        <span>© 2026 BOOKVERSE</span>
        <span>READ · DISCOVER · CONNECT</span>
      </footer>
    </main>
  );
}
