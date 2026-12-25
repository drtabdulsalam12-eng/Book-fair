import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import "./BOOKVERSE-CSS-ADDITIONS.css";
import Workspace, { InviteAcceptance } from "./Workspace";

type Role = "reader" | "author" | "publisher";
type User = { id: string; name: string; email: string; role: string; emailVerified: boolean; authorProfile?: { penName?: string; bio?: string; genres?: string[] } };
type ApiResult = { data?: { user?: User; accessToken?: string; emailSent?: boolean }; message?: string; error?: { message?: string } };
type Mode = "login" | "register" | "forgot" | "reset" | "account";
type Page = "home" | "shelves" | "community" | "security" | "delete-account" | "workspace" | "orders" | "cart" | "publisher";
const API_ORIGIN = ((import.meta as any).env?.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const API = `${API_ORIGIN}/api/v1/auth`;
const TOKEN = "bookverse_access_token";
async function request(path: string, body?: unknown, token?: string): Promise<ApiResult> {
  const response = await fetch(`${API}${path}`, { method: body === undefined ? "GET" : "POST", headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const result = await response.json().catch(() => ({})) as ApiResult;
  if (!response.ok) throw new Error(result.error?.message ?? "حصل خطأ. حاولي مرة تانية.");
  return result;
}
const roleName = (role: string) => (({ reader: "قارئ", author: "كاتب", publisher_owner: "مالك دار نشر", publisher_employee: "عامل نشر", owner: "مالك المنصة" } as Record<string, string>)[role] ?? role);

export default function App() {
  const [mode, setMode] = useState<Mode>("register");
  const [page, setPage] = useState<Page>("home");
  const [role, setRole] = useState<Role>("reader");
  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState(""); const [penName, setPenName] = useState(""); const [bio, setBio] = useState(""); const [genres, setGenres] = useState("");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [currentPassword, setCurrentPassword] = useState(""); const [newPassword, setNewPassword] = useState(""); const [code, setCode] = useState("");
  const [verificationPending, setVerificationPending] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [success, setSuccess] = useState(false); const [changeCodeRequested, setChangeCodeRequested] = useState(false); const [deletePassword, setDeletePassword] = useState(""); const [deleteCode, setDeleteCode] = useState(""); const [deleteCodeRequested, setDeleteCodeRequested] = useState(false); const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light"); const [settings, setSettings] = useState(false);
  const current = user ?? { id: "", name: "", email: "", role: "reader", emailVerified: false };
  const notify = (text: string, ok = false) => { setMessage(text); setSuccess(ok); };

  useEffect(() => {
    const token = sessionStorage.getItem(TOKEN);
    const verify = new URLSearchParams(location.search).get("token");
    if (verify && location.pathname !== "/accept-invite") {
      request("/verify-email", { token: verify }).then(r => { setMode("login"); notify(r.message ?? "تم تأكيد البريد.", true); }).catch(e => notify(e.message)).finally(() => history.replaceState({}, document.title, location.pathname));
    }
    if (token) request("/me", undefined, token).then(r => { if (r.data?.user) { setUser(r.data.user); setMode("account"); setPage("home"); } }).catch(() => { sessionStorage.removeItem(TOKEN); notify("انتهت الجلسة. سجّلي الدخول مرة تانية."); });
  }, []);
  function resetMode(next: Mode) { setMode(next); setMessage(""); setPassword(""); setCode(""); setNewPassword(""); setCurrentPassword(""); setVerificationPending(false); }

  async function auth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const body = mode === "register" ? { name: name.trim(), email: email.trim().toLowerCase(), password, role: role === "publisher" ? "reader" : role,
        ...(role === "author" ? { authorProfile: { penName: penName.trim(), bio: bio.trim(), genres: genres.split(",").map(s => s.trim()).filter(Boolean) } } : {}) }
        : { email: email.trim().toLowerCase(), password };
      const r = await request(mode === "register" ? "/register" : "/login", body);
      if (mode === "register") { if (role === "publisher") sessionStorage.setItem("bookverse_publisher_application_intent", "1"); setVerificationPending(true); setPassword(""); notify(role === "publisher" ? "تم إنشاء الحساب الأساسي. بعد تأكيد بريدك وتسجيل الدخول، هتنتقلي مباشرة لتقديم طلب اعتماد دار النشر." : (r.message ?? "تم إنشاء الحساب. راجعي بريدك لتأكيده."), !!r.data?.emailSent); }
      else if (r.data?.accessToken && r.data.user) { sessionStorage.setItem(TOKEN, r.data.accessToken); setUser(r.data.user); setMode("account"); const publisherIntent = sessionStorage.getItem("bookverse_publisher_application_intent") === "1"; setPage(publisherIntent ? "publisher" : "home"); if (publisherIntent) sessionStorage.removeItem("bookverse_publisher_application_intent"); setPassword(""); notify("تم تسجيل الدخول بنجاح.", true); }
      else throw new Error("استجابة تسجيل الدخول غير مكتملة.");
    } catch (e) { notify(e instanceof Error ? e.message : "تعذر إتمام الطلب."); }
    finally { setBusy(false); }
  }
  async function resend() { setBusy(true); try { const r = await request("/send-verification", { email: email.trim().toLowerCase() }); notify(r.message ?? "تم إرسال رابط جديد.", true); } catch (e) { notify(e instanceof Error ? e.message : "تعذر الإرسال."); } finally { setBusy(false); } }
  async function forgot(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); try { const r = await request("/forgot-password", { email: email.trim().toLowerCase() }); notify(r.message ?? "لو البريد مسجل هيوصلك كود.", true); setMode("reset"); } catch (e) { notify(e instanceof Error ? e.message : "تعذر الطلب."); } finally { setBusy(false); } }
  async function reset(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); try { const r = await request("/reset-password", { email: email.trim().toLowerCase(), code, newPassword }); notify(r.message ?? "تم تغيير كلمة المرور.", true); resetMode("login"); } catch (e) { notify(e instanceof Error ? e.message : "تعذر التغيير."); } finally { setBusy(false); } }
  async function requestChange(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const token = sessionStorage.getItem(TOKEN); if (!token) return logout(); setBusy(true); try { const r = await request("/change-password/request-code", { currentPassword }, token); setChangeCodeRequested(true); notify(r.message ?? "تم إرسال كود التحقق.", true); } catch (e) { notify(e instanceof Error ? e.message : "تعذر الإرسال."); } finally { setBusy(false); } }
  async function confirmChange(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const token = sessionStorage.getItem(TOKEN); if (!token) return logout(); setBusy(true); try { const r = await request("/change-password/confirm", { currentPassword, newPassword, code }, token); logout(); notify(r.message ?? "تم تغيير كلمة المرور. سجّلي الدخول من جديد.", true); } catch (e) { notify(e instanceof Error ? e.message : "تعذر التغيير."); } finally { setBusy(false); } }

  async function requestDeleteCode(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const token = sessionStorage.getItem(TOKEN); if (!token) return logout(); setBusy(true); try { const r = await request("/delete-account/request-code", { currentPassword: deletePassword }, token); setDeleteCodeRequested(true); notify(r.message ?? "تم إرسال كود التأكيد إلى بريدك.", true); } catch (e) { notify(e instanceof Error ? e.message : "تعذر إرسال كود الحذف."); } finally { setBusy(false); } }
  async function confirmDeleteAccount(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const token = sessionStorage.getItem(TOKEN); if (!token) return logout(); if (!deleteConfirmed) return notify("أكدي فهمك لنتائج حذف الحساب أولًا."); setBusy(true); try { const r = await request("/delete-account/confirm", { currentPassword: deletePassword, code: deleteCode, confirmation: "DELETE" }, token); sessionStorage.removeItem(TOKEN); setUser(null); setMode("login"); setPage("home"); setSettings(false); setDeletePassword(""); setDeleteCode(""); setDeleteCodeRequested(false); setDeleteConfirmed(false); setMessage(r.message ?? "تم إغلاق الحساب."); setSuccess(true); } catch (e) { notify(e instanceof Error ? e.message : "تعذر إغلاق الحساب."); } finally { setBusy(false); } }

  function logout() { sessionStorage.removeItem(TOKEN); setUser(null); setMode("login"); setPage("home"); setSettings(false); setChangeCodeRequested(false); setMessage(""); }


  const msg = message && <div className={`form-message ${success ? "success" : ""}`}>{message}</div>;
  const passField = (value: string, setter: (s: string) => void, label: string, auto = "new-password") => <label className="field"><span>{label}</span><input type="password" value={value} onChange={e => setter(e.target.value)} minLength={8} maxLength={72} autoComplete={auto} dir="ltr" required/></label>;

   if (new URLSearchParams(location.search).has("token") && location.pathname==="/accept-invite") return <InviteAcceptance />;
  if (!user || mode !== "account") return <main className={`app-shell ${theme === "dark" ? "dark-theme" : ""}`} dir="rtl">
    <header className="site-header"><a className="wordmark">BOOKVERSE®</a><span className="header-caption">مساحة تلتقي فيها الحكايات</span></header>
    <section className="auth-layout"><div className="editorial"><div className="eyebrow">عالم من الكتب ينتظرك</div><h1>لكل قراءة<br/><span>حكاية تبدأ.</span></h1><p className="editorial-description">اكتشفي كتبًا جديدة، تعرّفي على كتّابها، واجعلي رحلتك مع القراءة أكثر اتصالًا بالعالم من حولك.</p></div>
      <section className="auth-panel">
        {verificationPending ? <><div className="section-eyebrow">ONE MORE STEP</div><h2>تأكدي من بريدك</h2><p className="panel-description">افتحي رسالة BOOKVERSE واضغطي رابط التأكيد.</p><button className="primary-button" onClick={resend} disabled={busy}>إعادة إرسال رابط التحقق</button><button className="text-button" onClick={() => resetMode("login")}>العودة للدخول</button>{msg}</>
        : mode === "forgot" ? <><h2>استعادة كلمة المرور</h2><form onSubmit={forgot}><label className="field"><span>البريد الإلكتروني</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} dir="ltr" required/></label><button className="primary-button">إرسال كود الاستعادة</button></form>{msg}<button className="text-button" onClick={() => resetMode("login")}>العودة للدخول</button></>
        : mode === "reset" ? <><h2>تعيين كلمة مرور جديدة</h2><form onSubmit={reset}><label className="field"><span>البريد الإلكتروني</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} dir="ltr" required/></label><label className="field"><span>كود التحقق</span><input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} required/></label>{passField(newPassword, setNewPassword, "كلمة المرور الجديدة")}<button className="primary-button" disabled={busy || code.length !== 6}>تغيير كلمة المرور</button></form>{msg}</>
        : <><div className="section-eyebrow">{mode === "register" ? "CREATE YOUR ACCOUNT" : "WELCOME BACK"}</div><h2>{mode === "register" ? "اختاري نوع حسابك" : "تسجيل الدخول"}</h2><div className="auth-tabs"><button className={mode === "register" ? "active" : ""} onClick={() => resetMode("register")}>حساب جديد</button><button className={mode === "login" ? "active" : ""} onClick={() => resetMode("login")}>تسجيل الدخول</button></div>
          {mode === "register" && <div className="role-picker"><button type="button" className={`role-card ${role === "reader" ? "active" : ""}`} onClick={() => setRole("reader")}><b>قارئ · Reader</b><small>رفوفك ومراجعاتك ونقاشاتك.</small></button><button type="button" className={`role-card ${role === "author" ? "active" : ""}`} onClick={() => setRole("author")}><b>كاتب · Author</b><small>ملفك الأدبي وتحديثاتك للقرّاء.</small></button><button type="button" className={`role-card ${role === "publisher" ? "active" : ""}`} onClick={() => setRole("publisher")}><b>دار نشر · Publisher</b><small>إنشاء حساب أساسي ثم تقديم طلب اعتماد الدار ومراجعة المستندات.</small></button></div>}
          {mode === "register" && <div className="role-note">{role === "publisher" ? "طلب دار النشر يحتاج اعتماد مالك المنصة. بعد تأكيد البريد وتسجيل الدخول، هتفتحي مباشرة نموذج بيانات الدار والمستندات." : "مالك دار النشر يتطلب اعتمادًا من Owner، والموظف يدخل بكود دعوة. حساب Owner لا يُنشأ من التسجيل العام."}</div>}
          <form onSubmit={auth}>{mode === "register" && <label className="field"><span>الاسم بالكامل</span><input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={80} required/></label>}
            {mode === "register" && role === "author" && <><label className="field"><span>الاسم الأدبي (اختياري)</span><input value={penName} onChange={e => setPenName(e.target.value)} maxLength={80}/></label><label className="field"><span>نبذة عنك</span><textarea value={bio} onChange={e => setBio(e.target.value)} maxLength={500} rows={3}/></label><label className="field"><span>مجالات الكتابة (بفواصل)</span><input value={genres} onChange={e => setGenres(e.target.value)} maxLength={160}/></label></>}
            <label className="field"><span>البريد الإلكتروني</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} dir="ltr" required/></label>{passField(password, setPassword, "كلمة المرور", mode === "login" ? "current-password" : "new-password")}<button className="primary-button" disabled={busy}>{busy ? "جارٍ التنفيذ..." : mode === "register" ? "إنشاء الحساب" : "تسجيل الدخول"}</button></form>
          {mode === "login" && <button className="text-button" onClick={() => resetMode("forgot")}>نسيت كلمة المرور؟</button>}{msg}</>}
      </section>
    </section>
  </main>;

  return <main className={`app-shell ${theme === "dark" ? "dark-theme" : ""}`} dir="rtl">
    <header className="app-header"><a className="wordmark" href="#" aria-label="BOOKVERSE - الرئيسية" onClick={e => { e.preventDefault(); setPage("home"); }}>BOOKVERSE®</a><nav className="main-nav"><button className={page === "home" ? "active" : ""} onClick={() => setPage("home")}>الرئيسية</button>{(current.role==="reader"||current.role==="author")&&<><button className={page === "shelves" ? "active" : ""} onClick={() => setPage("shelves")}>رفوفي</button><button className={page === "orders" ? "active" : ""} onClick={() => setPage("orders")}>طلباتي</button><button className={page === "community" ? "active" : ""} onClick={() => setPage("community")}>الكوميونتي</button></>}<button className={page === "workspace" ? "active" : ""} onClick={() => setPage("workspace")}>{current.role.startsWith("publisher_")?"طلبات الدار":"مساحة العمل"}</button></nav><div className="header-actions"><button className="avatar" aria-label="فتح إعدادات الحساب" aria-expanded={settings} onClick={() => setSettings(!settings)}>{current.name.slice(0, 1)}</button>{settings && <div className="floating-panel settings-panel"><b>الإعدادات</b><p>نوع الحساب: {roleName(current.role)}</p><button className="mini-link" onClick={() => setPage("orders")}>طلباتي</button><button className="mini-link" onClick={() => setPage("cart")}>سلة الشراء</button><button className="mini-link" onClick={() => setPage("security")}>الأمان وتغيير كلمة المرور</button><button className="mini-link danger-link" onClick={() => { setPage("delete-account"); setSettings(false); }}>حذف الحساب</button><button className="mini-link" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>تبديل المظهر</button><button className="mini-link" onClick={logout}>تسجيل الخروج</button></div>}</div></header>
    <div className="welcome-strip"><div><div className="eyebrow">مساحتك في BOOKVERSE</div><h1>أهلًا، {current.name.split(" ")[0]} <span>{current.role === "author" ? "مساحتك مع القرّاء" : "ماذا ستقرأ اليوم؟"}</span></h1><p>{current.role === "author" ? "شاركي أفكارك وتحديثاتك وتواصلي مع مجتمع القرّاء." : "كل كتاب جديد هو بداية لعالم مختلف."}</p></div><div className="welcome-mark">B<span>.</span></div></div>
    <main className="workspace">
      {page === "home" && <Workspace user={current} initialTab="home" />}{page === "publisher" && <Workspace user={current} initialTab="publisher" />}
      {(page === "workspace" || page === "shelves" || page === "community" || page === "orders" || page === "cart") && <Workspace user={current} initialTab={page === "shelves" ? "shelf" : page === "orders" ? "orders" : page === "cart" ? "cart" : page === "workspace" && current.role.startsWith("publisher_") ? "orders" : page === "workspace" && current.role === "owner" ? "owner" : "community"} />}
      {page === "delete-account" && <section className="auth-panel security-card delete-account-card"><div className="section-eyebrow">ACCOUNT CONTROL</div><h2>حذف الحساب</h2><p className="panel-description">الحساب: {current.email} · {roleName(current.role)}</p>{(["reader","author","publisher_employee"].includes(current.role)) ? <><p>سيتم حذف الملف الشخصي والمنشورات والتعليقات والرفوف والسلة والمتابعات والإشعارات. ستُحفظ سجلات الطلبات المكتملة بعد إخفاء بيانات الحساب.</p><p className="setting-hint">لا يمكن إغلاق الحساب أثناء وجود طلبات لم تكتمل أو لم تُلغَ. العملية نهائية ولا يمكن التراجع عنها.</p>{!deleteCodeRequested ? <form onSubmit={requestDeleteCode}>{passField(deletePassword,setDeletePassword,"كلمة المرور الحالية","current-password")}<button className="primary-button danger-button" disabled={busy}>إرسال كود تأكيد الحذف</button></form> : <form onSubmit={confirmDeleteAccount}><label className="field"><span>كود التأكيد المرسل إلى بريدك</span><input inputMode="numeric" value={deleteCode} onChange={e=>setDeleteCode(e.target.value.replace(/\D/g,"").slice(0,6))} maxLength={6} required/></label><label className="field"><span>كلمة المرور الحالية</span><input type="password" value={deletePassword} onChange={e=>setDeletePassword(e.target.value)} maxLength={72} autoComplete="current-password" required/></label><label className="delete-confirm-check"><input type="checkbox" checked={deleteConfirmed} onChange={e=>setDeleteConfirmed(e.target.checked)}/> أفهم أن حذف الحساب نهائي وأن المحتوى المرتبط به سيُزال.</label><button className="primary-button danger-button" disabled={busy||deleteCode.length!==6||!deleteConfirmed}>تأكيد حذف الحساب نهائيًا</button></form>}</> : <p>حذف حساب مالك المنصة أو مالك دار النشر يحتاج نقل الملكية أو إجراء إداري أولًا. تواصلي مع دعم BOOKVERSE.</p>}{msg}<button className="text-button" onClick={()=>{setPage("home");setDeleteCodeRequested(false);setDeleteConfirmed(false);}}>إلغاء والعودة للتطبيق</button></section>}
      {page === "security" && <section className="auth-panel security-card"><div className="section-eyebrow">ACCOUNT SECURITY</div><h2>الأمان وتغيير كلمة المرور</h2><p className="panel-description">الحساب: {current.email} · {roleName(current.role)}</p>{!changeCodeRequested ? <form onSubmit={requestChange}>{passField(currentPassword, setCurrentPassword, "كلمة المرور الحالية", "current-password")}<button className="primary-button" disabled={busy}>إرسال كود التحقق</button></form> : <form onSubmit={confirmChange}><label className="field"><span>كود التحقق (6 أرقام)</span><input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} required/></label>{passField(newPassword, setNewPassword, "كلمة المرور الجديدة")}<button className="primary-button" disabled={busy || code.length !== 6}>تأكيد تغيير كلمة المرور</button></form>}{msg}<button className="text-button" onClick={() => setPage("home")}>العودة للتطبيق</button></section>}
    </main><footer className="site-footer"><span>© 2026 BOOKVERSE</span><span>READ · DISCOVER · CONNECT</span></footer>
  </main>;
}
