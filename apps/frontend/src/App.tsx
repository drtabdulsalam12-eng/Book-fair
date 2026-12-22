import { FormEvent, useState } from "react";

type User = { id: string; name: string; email: string; role: string; emailVerified: boolean };
type ApiResponse = { data?: { user: User; accessToken?: string }; error?: { message?: string } };
const API = "/api/v1/auth";

export default function App() {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [user, setUser] = useState<User | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch(`${API}/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(mode === "register" ? { name } : {}), email, password }) });
      const result = await response.json() as ApiResponse;
      if (!response.ok || !result.data) throw new Error(result.error?.message ?? "حصل خطأ. جربي تاني.");
      if (result.data.accessToken) sessionStorage.setItem("bookverse_access_token", result.data.accessToken);
      setUser(result.data.user); setMessage(mode === "register" ? "تم إنشاء الحساب بنجاح." : "تم تسجيل الدخول بنجاح.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "تعذر الاتصال بالخادم."); }
    finally { setBusy(false); }
  }

  function logout() { sessionStorage.removeItem("bookverse_access_token"); setUser(null); setMessage("تم تسجيل الخروج."); }

  return <main className="shell" dir="rtl">
    <header className="topbar"><a className="brand" href="#home">BOOKVERSE<span>®</span></a><span className="top-note">A DIGITAL CULTURAL ECOSYSTEM</span></header>
    <section className="layout" id="home">
      <div className="intro"><div className="kicker"><i /> عالمك الثقافي يبدأ من هنا</div><h1>كل كتاب<br/><em>يفتح عالَم.</em></h1><p>اكتشفي الكتب، تابعي الكتّاب، واصنعي رحلتك القرائية في مساحة واحدة.</p><div className="intro-foot"><span>DISCOVER</span><b>·</b><span>READ</span><b>·</b><span>CONNECT</span></div></div>
      <section className="auth-card">
        {user ? <div className="success-view"><div className="success-icon">✓</div><div className="kicker">ACCOUNT READY</div><h2>أهلًا، {user.name}</h2><p>حسابك اتجهّز. دي أول خطوة في رحلتك على BOOKVERSE.</p><div className="user-line"><span>البريد الإلكتروني</span><b>{user.email}</b></div><div className="user-line"><span>نوع الحساب</span><b>قارئ</b></div><button className="primary" onClick={logout}>تسجيل الخروج</button></div> : <><div className="card-heading"><div><div className="kicker">WELCOME TO BOOKVERSE</div><h2>{mode === "register" ? "ابدئي رحلتك" : "أهلًا بعودتك"}</h2><p>{mode === "register" ? "أنشئي حسابك واكتشفي عالمًا من الكتب." : "سجّلي الدخول للمتابعة إلى حسابك."}</p></div><div className="book-mark">B.</div></div>
          <div className="tabs"><button className={mode === "register" ? "active" : ""} onClick={() => {setMode("register");setMessage("");}}>حساب جديد</button><button className={mode === "login" ? "active" : ""} onClick={() => {setMode("login");setMessage("");}}>تسجيل الدخول</button></div>
          <form onSubmit={submit}>
            {mode === "register" && <label>الاسم بالكامل<input value={name} onChange={e => setName(e.target.value)} placeholder="اكتبي اسمك" minLength={2} maxLength={80} required autoComplete="name"/></label>}
            <label>البريد الإلكتروني<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required autoComplete="email" dir="ltr"/></label>
            <label>كلمة المرور<input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="8 أحرف على الأقل" minLength={8} maxLength={72} required autoComplete={mode === "register" ? "new-password" : "current-password"}/></label>
            <button className="primary" disabled={busy}>{busy ? "لحظة واحدة..." : mode === "register" ? "إنشاء الحساب" : "تسجيل الدخول"}<span>↗</span></button>
          </form>
          {message && <div className={message.includes("نجاح") || message.includes("تسجيل الخروج") ? "notice ok" : "notice"} role="status">{message}</div>}
          <p className="legal">بالمتابعة، أنتِ توافقين على شروط الاستخدام وسياسة الخصوصية.</p>
        </>}
      </section>
    </section>
    <footer><span>© 2026 BOOKVERSE</span><span>READ BEYOND THE PAGES.</span></footer>
  </main>;
}
