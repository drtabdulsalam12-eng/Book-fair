import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import "./BOOKVERSE-CSS-ADDITIONS.css";
import Workspace, { InviteAcceptance } from "./Workspace";

type Role = "reader" | "author";
type User = { id: string; name: string; email: string; role: string; emailVerified: boolean; authorProfile?: { penName?: string; bio?: string; genres?: string[] } };
type ApiResult = { data?: { user?: User; accessToken?: string; emailSent?: boolean }; message?: string; error?: { message?: string } };
type Mode = "login" | "register" | "forgot" | "reset" | "account";
type Page = "home" | "shelves" | "community" | "security" | "workspace";
type Status = "reading" | "want" | "done";
type Book = { id: number; title: string; author: string; publisher: string; category: string; color: string; status: Status };
type Post = { id: string; author: string; role: Role; kind: string; title: string; body: string; book?: string; likes: number; liked: boolean; comments: { id: string; author: string; body: string }[]; date: number };
const API = "/api/v1/auth";
const TOKEN = "bookverse_access_token";
const seedBooks: Book[] = [
  { id: 1, title: "عالم صوفي", author: "جوستاين غاردر", publisher: "دار المدى", category: "فلسفة", color: "sand", status: "reading" },
  { id: 2, title: "عزازيل", author: "يوسف زيدان", publisher: "دار الشروق", category: "رواية", color: "rose", status: "want" },
  { id: 3, title: "فن اللامبالاة", author: "مارك مانسون", publisher: "التنوير", category: "فكر", color: "blue", status: "done" },
  { id: 4, title: "رجال في الشمس", author: "غسان كنفاني", publisher: "مؤسسة الأبحاث", category: "أدب", color: "olive", status: "reading" },
  { id: 5, title: "مئة عام من العزلة", author: "غابرييل غارسيا ماركيز", publisher: "دار التنوير", category: "رواية", color: "plum", status: "want" },
  { id: 6, title: "الأيام", author: "طه حسين", publisher: "دار المعارف", category: "سيرة", color: "gold", status: "done" },
];
const seedPosts: Post[] = [
  { id: "sample-1", author: "مريم أحمد", role: "reader", kind: "نقاش", title: "كتاب غيّر طريقة تفكيري", body: "إيه الكتاب اللي خلاكم تبصوا لموضوع عادي من زاوية مختلفة؟ بدور على ترشيحات تستحق النقاش.", likes: 18, liked: false, comments: [], date: Date.now() - 3600000 },
  { id: "sample-2", author: "أحمد سامح", role: "author", kind: "تحديث كاتب", title: "من كواليس الكتابة", body: "أحيانًا الفكرة بتبدأ بسؤال صغير وبعدها تتحول لعالم كامل. بتحبوا الكاتب يسيب مساحة للتأويل؟", likes: 32, liked: false, comments: [], date: Date.now() - 7200000 },
];
async function request(path: string, body?: unknown, token?: string): Promise<ApiResult> {
  const response = await fetch(`${API}${path}`, { method: body === undefined ? "GET" : "POST", headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const result = await response.json().catch(() => ({})) as ApiResult;
  if (!response.ok) throw new Error(result.error?.message ?? "حصل خطأ. حاولي مرة تانية.");
  return result;
}
function localRead<T>(key: string, fallback: T): T { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } }
const roleName = (role: string) => (({ reader: "قارئ", author: "كاتب", publisher_owner: "مالك دار نشر", publisher_employee: "عامل نشر", owner: "مالك المنصة" } as Record<string, string>)[role] ?? role);

export default function App() {
  const [mode, setMode] = useState<Mode>("register");
  const [page, setPage] = useState<Page>("home");
  const [role, setRole] = useState<Role>("reader");
  const [user, setUser] = useState<User | null>(null);
  const [name, setName] = useState(""); const [penName, setPenName] = useState(""); const [bio, setBio] = useState(""); const [genres, setGenres] = useState("");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [currentPassword, setCurrentPassword] = useState(""); const [newPassword, setNewPassword] = useState(""); const [code, setCode] = useState("");
  const [verificationPending, setVerificationPending] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [success, setSuccess] = useState(false); const [changeCodeRequested, setChangeCodeRequested] = useState(false);
  const [books, setBooks] = useState<Book[]>(seedBooks); const [shelf, setShelf] = useState<Status | "all">("all"); const [query, setQuery] = useState("");
  const [posts, setPosts] = useState<Post[]>(seedPosts); const [postTitle, setPostTitle] = useState(""); const [postBody, setPostBody] = useState(""); const [postBook, setPostBook] = useState(""); const [postKind, setPostKind] = useState("نقاش"); const [comment, setComment] = useState<Record<string, string>>({});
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
  useEffect(() => {
    if (!user) return;
    setBooks(localRead(`bookverse:shelves:${user.id}`, seedBooks));
    setPosts(localRead(`bookverse:community:${user.id}`, seedPosts));
  }, [user?.id]);
  const filtered = useMemo(() => books.filter(b => `${b.title} ${b.author} ${b.publisher}`.toLowerCase().includes(query.toLowerCase())), [books, query]);
  const shelfBooks = books.filter(b => shelf === "all" || b.status === shelf);
  function saveBooks(next: Book[]) { setBooks(next); if (user) localStorage.setItem(`bookverse:shelves:${user.id}`, JSON.stringify(next)); }
  function savePosts(next: Post[]) { setPosts(next); if (user) localStorage.setItem(`bookverse:community:${user.id}`, JSON.stringify(next)); }
  function changeStatus(id: number, status: Status) { saveBooks(books.map(b => b.id === id ? { ...b, status } : b)); }
  function resetMode(next: Mode) { setMode(next); setMessage(""); setPassword(""); setCode(""); setNewPassword(""); setCurrentPassword(""); setVerificationPending(false); }

  async function auth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage("");
    try {
      const body = mode === "register" ? { name: name.trim(), email: email.trim().toLowerCase(), password, role,
        ...(role === "author" ? { authorProfile: { penName: penName.trim(), bio: bio.trim(), genres: genres.split(",").map(s => s.trim()).filter(Boolean) } } : {}) }
        : { email: email.trim().toLowerCase(), password };
      const r = await request(mode === "register" ? "/register" : "/login", body);
      if (mode === "register") { setVerificationPending(true); setPassword(""); notify(r.message ?? "تم إنشاء الحساب. راجعي بريدك لتأكيده.", !!r.data?.emailSent); }
      else if (r.data?.accessToken && r.data.user) { sessionStorage.setItem(TOKEN, r.data.accessToken); setUser(r.data.user); setMode("account"); setPage("home"); setPassword(""); notify("تم تسجيل الدخول بنجاح.", true); }
      else throw new Error("استجابة تسجيل الدخول غير مكتملة.");
    } catch (e) { notify(e instanceof Error ? e.message : "تعذر إتمام الطلب."); }
    finally { setBusy(false); }
  }
  async function resend() { setBusy(true); try { const r = await request("/send-verification", { email: email.trim().toLowerCase() }); notify(r.message ?? "تم إرسال رابط جديد.", true); } catch (e) { notify(e instanceof Error ? e.message : "تعذر الإرسال."); } finally { setBusy(false); } }
  async function forgot(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); try { const r = await request("/forgot-password", { email: email.trim().toLowerCase() }); notify(r.message ?? "لو البريد مسجل هيوصلك كود.", true); setMode("reset"); } catch (e) { notify(e instanceof Error ? e.message : "تعذر الطلب."); } finally { setBusy(false); } }
  async function reset(e: FormEvent<HTMLFormElement>) { e.preventDefault(); setBusy(true); try { const r = await request("/reset-password", { email: email.trim().toLowerCase(), code, newPassword }); notify(r.message ?? "تم تغيير كلمة المرور.", true); resetMode("login"); } catch (e) { notify(e instanceof Error ? e.message : "تعذر التغيير."); } finally { setBusy(false); } }
  async function requestChange(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const token = sessionStorage.getItem(TOKEN); if (!token) return logout(); setBusy(true); try { const r = await request("/change-password/request-code", { currentPassword }, token); setChangeCodeRequested(true); notify(r.message ?? "تم إرسال كود التحقق.", true); } catch (e) { notify(e instanceof Error ? e.message : "تعذر الإرسال."); } finally { setBusy(false); } }
  async function confirmChange(e: FormEvent<HTMLFormElement>) { e.preventDefault(); const token = sessionStorage.getItem(TOKEN); if (!token) return logout(); setBusy(true); try { const r = await request("/change-password/confirm", { currentPassword, newPassword, code }, token); logout(); notify(r.message ?? "تم تغيير كلمة المرور. سجّلي الدخول من جديد.", true); } catch (e) { notify(e instanceof Error ? e.message : "تعذر التغيير."); } finally { setBusy(false); } }
  function logout() { sessionStorage.removeItem(TOKEN); setUser(null); setMode("login"); setPage("home"); setSettings(false); setChangeCodeRequested(false); setMessage(""); }

  function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!user || !postTitle.trim() || !postBody.trim()) return;
    const item: Post = { id: crypto.randomUUID(), author: user.role === "author" ? user.authorProfile?.penName || user.name : user.name, role: user.role === "author" ? "author" : "reader", kind: user.role === "author" ? postKind : postKind === "مراجعة" ? "مراجعة" : "نقاش", title: postTitle.trim(), body: postBody.trim(), ...(postBook.trim() ? { book: postBook.trim() } : {}), likes: 0, liked: false, comments: [], date: Date.now() };
    savePosts([item, ...posts]); setPostTitle(""); setPostBody(""); setPostBook(""); notify("تم حفظ المشاركة على هذا المتصفح.", true);
  }
  function like(id: string) { savePosts(posts.map(p => p.id === id ? { ...p, liked: !p.liked, likes: Math.max(0, p.likes + (p.liked ? -1 : 1)) } : p)); }
  function addComment(id: string) { const value = (comment[id] ?? "").trim(); if (!value || !user) return; savePosts(posts.map(p => p.id === id ? { ...p, comments: [...p.comments, { id: crypto.randomUUID(), author: user.name, body: value }] } : p)); setComment(old => ({ ...old, [id]: "" })); }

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
          {mode === "register" && <div className="role-picker"><button type="button" className={`role-card ${role === "reader" ? "active" : ""}`} onClick={() => setRole("reader")}><b>قارئ · Reader</b><small>رفوفك ومراجعاتك ونقاشاتك.</small></button><button type="button" className={`role-card ${role === "author" ? "active" : ""}`} onClick={() => setRole("author")}><b>كاتب · Author</b><small>ملفك الأدبي وتحديثاتك للقرّاء.</small></button></div>}
          {mode === "register" && <div className="role-note">مالك دار النشر يتطلب اعتمادًا من Owner، والموظف يدخل بكود دعوة. حساب Owner لا يُنشأ من التسجيل العام.</div>}
          <form onSubmit={auth}>{mode === "register" && <label className="field"><span>الاسم بالكامل</span><input value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={80} required/></label>}
            {mode === "register" && role === "author" && <><label className="field"><span>الاسم الأدبي (اختياري)</span><input value={penName} onChange={e => setPenName(e.target.value)} maxLength={80}/></label><label className="field"><span>نبذة عنك</span><textarea value={bio} onChange={e => setBio(e.target.value)} maxLength={500} rows={3}/></label><label className="field"><span>مجالات الكتابة (بفواصل)</span><input value={genres} onChange={e => setGenres(e.target.value)} maxLength={160}/></label></>}
            <label className="field"><span>البريد الإلكتروني</span><input type="email" value={email} onChange={e => setEmail(e.target.value)} dir="ltr" required/></label>{passField(password, setPassword, "كلمة المرور", mode === "login" ? "current-password" : "new-password")}<button className="primary-button" disabled={busy}>{busy ? "جارٍ التنفيذ..." : mode === "register" ? "إنشاء الحساب" : "تسجيل الدخول"}</button></form>
          {mode === "login" && <button className="text-button" onClick={() => resetMode("forgot")}>نسيت كلمة المرور؟</button>}{msg}</>}
      </section>
    </section>
  </main>;

  return <main className={`app-shell ${theme === "dark" ? "dark-theme" : ""}`} dir="rtl">
    <header className="app-header"><a className="wordmark" onClick={() => setPage("home")}>BOOKVERSE®</a><nav className="main-nav"><button className={page === "home" ? "active" : ""} onClick={() => setPage("home")}>الرئيسية</button><button className={page === "shelves" ? "active" : ""} onClick={() => setPage("shelves")}>رفوفي</button><button className={page === "community" ? "active" : ""} onClick={() => setPage("community")}>الكوميونتي</button><button className={page === "workspace" ? "active" : ""} onClick={() => setPage("workspace")}>مساحة العمل</button></nav><div className="header-actions"><button className="avatar" onClick={() => setSettings(!settings)}>{current.name.slice(0, 1)}</button>{settings && <div className="floating-panel settings-panel"><b>الإعدادات</b><p>نوع الحساب: {roleName(current.role)}</p><button className="mini-link" onClick={() => setPage("security")}>الأمان وتغيير كلمة المرور</button><button className="mini-link" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>تبديل المظهر</button><button className="mini-link" onClick={logout}>تسجيل الخروج</button></div>}</div></header>
    <div className="welcome-strip"><div><div className="eyebrow">مساحتك في BOOKVERSE</div><h1>أهلًا، {current.name.split(" ")[0]} <span>{current.role === "author" ? "مساحتك مع القرّاء" : "ماذا ستقرأ اليوم؟"}</span></h1><p>{current.role === "author" ? "شاركي أفكارك وتحديثاتك وتواصلي مع مجتمع القرّاء." : "كل كتاب جديد هو بداية لعالم مختلف."}</p></div><div className="welcome-mark">B<span>.</span></div></div>
    <main className="workspace">
      {page === "home" && <><section className="search-section"><div className="section-heading"><div><div className="section-eyebrow">FIND YOUR NEXT STORY</div><h2>ابحثي عن كتابك القادم</h2></div></div><div className="search-bar"><span>⌕</span><input value={query} onChange={e => setQuery(e.target.value)} placeholder="اسم الكتاب، الكاتب، أو دار النشر..."/></div></section><section className="map-section"><div className="section-heading"><div><div className="section-eyebrow">CAIRO INTERNATIONAL BOOK FAIR</div><h2>خريطة المعرض</h2><p className="section-description">مخطط توضيحي غير جغرافي، وليس مواقع أجنحة فعلية.</p></div><span className="map-tag">معاينة</span></div><div className="fair-map"><div className="map-entrance">المدخل الرئيسي</div><div className="map-lanes"><div className="map-hall hall-a"><b>A</b><span>قاعة A</span><small>كتب وأدب</small></div><div className="map-hall hall-b"><b>B</b><span>قاعة B</span><small>فكر ومعرفة</small></div><div className="map-hall hall-c"><b>C</b><span>قاعة C</span><small>ناشرون مستقلون</small></div></div></div></section><section className="books-section"><div className="section-heading"><div><div className="section-eyebrow">CURATED FOR YOU</div><h2>اختيارات تستحق الاكتشاف</h2></div></div><div className="book-grid">{filtered.map(b => <article className="book-card" key={b.id}><div className={`book-cover ${b.color}`}><span className="cover-brand">BOOKVERSE</span><strong>{b.title}</strong><small>{b.author}</small></div><div className="book-info"><span className="book-category">{b.category}</span><h3>{b.title}</h3><p>{b.author}</p><div className="book-card-actions"><button onClick={() => changeStatus(b.id, "want")}>＋ للأمنيات</button><button className="add-shelf" onClick={() => changeStatus(b.id, "reading")}>＋ رفوفي</button></div></div></article>)}</div></section></>}
      {false && page === "shelves" && <section className="shelves-page"><div className="section-heading"><div><div className="section-eyebrow">YOUR PERSONAL LIBRARY</div><h2>رفوفي</h2><p className="section-description">الرفوف محفوظة محليًا على هذا المتصفح.</p></div><div className="shelf-total">{books.length}<small>كتاب</small></div></div><div className="shelf-tabs">{([{id:"all",label:"كل الكتب"},{id:"reading",label:"أقرأ حاليًا"},{id:"want",label:"أمنياتي"},{id:"done",label:"أنهيتها"}] as const).map(f => <button key={f.id} className={shelf === f.id ? "active" : ""} onClick={() => setShelf(f.id)}>{f.label}<span>{f.id === "all" ? books.length : books.filter(b => b.status === f.id).length}</span></button>)}</div><div className="shelf-book-list">{shelfBooks.map(b => <article className="shelf-book" key={b.id}><div className={`mini-cover ${b.color}`}><strong>{b.title}</strong></div><div className="shelf-book-details"><span>{b.category}</span><h3>{b.title}</h3><p>{b.author} · {b.publisher}</p></div><select value={b.status} onChange={e => changeStatus(b.id, e.target.value as Status)}><option value="reading">أقرأ حاليًا</option><option value="want">أمنياتي</option><option value="done">أنهيته</option></select></article>)}</div></section>}
      {false && page === "community" && <section className="community-page"><div className="section-heading"><div><div className="section-eyebrow">BOOKVERSE COMMUNITY</div><h2>الكوميونتي</h2><p className="section-description">{current.role === "author" ? "مساحة للكاتب لمشاركة التحديثات وفتح نقاشات مع القرّاء." : "مساحة للقرّاء لتبادل الترشيحات والمراجعات والنقاشات."}</p></div><span className="account-role-pill">{roleName(current.role)}</span></div><div className="community-layout"><div className="community-feed"><section className="community-composer"><h3>{current.role === "author" ? "شاركي مجتمع القرّاء" : "ابدئي نقاشًا جديدًا"}</h3><form onSubmit={publish}>{current.role === "author" && <select value={postKind} onChange={e => setPostKind(e.target.value)}><option>تحديث كاتب</option><option>نقاش</option><option>مراجعة</option></select>}{current.role === "reader" && <select value={postKind === "مراجعة" ? "مراجعة" : "نقاش"} onChange={e => setPostKind(e.target.value)}><option>نقاش</option><option>مراجعة</option></select>}<input value={postTitle} onChange={e => setPostTitle(e.target.value)} placeholder="عنوان المشاركة" maxLength={100} required/><textarea value={postBody} onChange={e => setPostBody(e.target.value)} placeholder="شاركي فكرتك أو سؤالك..." maxLength={1500} required/><input value={postBook} onChange={e => setPostBook(e.target.value)} placeholder="اسم الكتاب (اختياري)" maxLength={100}/><button className="primary-button">نشر المشاركة</button></form><p className="community-disclaimer">المنشورات والتعليقات والتفاعلات محفوظة محليًا في هذا المتصفح فقط، وليست عامة بين المستخدمين بعد.</p></section>{posts.slice().sort((a,b) => b.date-a.date).map(p => <article className="community-post" key={p.id}><div className="community-post-head"><div className="community-avatar">{p.author.slice(0,1)}</div><div><strong>{p.author}</strong><small>{roleName(p.role)} · {new Date(p.date).toLocaleDateString("ar-EG")}</small></div><span className="post-kind">{p.kind}</span></div><h3>{p.title}</h3><p>{p.body}</p>{p.book && <div className="post-meta">عن كتاب: {p.book}</div>}<div className="post-actions"><button onClick={() => like(p.id)}>{p.liked ? "♥ أعجبني" : "♡ إعجاب"} · {p.likes}</button><span>التعليقات · {p.comments.length}</span></div>{p.comments.map(c => <div className="comment-item" key={c.id}><b>{c.author}:</b> {c.body}</div>)}<form className="comment-form" onSubmit={e => { e.preventDefault(); addComment(p.id); }}><input value={comment[p.id] ?? ""} onChange={e => setComment(old => ({ ...old, [p.id]: e.target.value }))} placeholder="اكتبي تعليقًا..." maxLength={500}/><button>إرسال</button></form></article>)}</div><aside className="community-sidebar"><section className="community-side-card"><h3>مساحتك في المجتمع</h3><p>{current.role === "author" ? "قدّمي نفسك للقرّاء وشاركي أخبار أعمالك وافتحي حوارًا حول أفكارك." : "اسألي وناقشي واكتبي مراجعات تساعد غيرك في اختيار قراءته القادمة."}</p></section><section className="community-side-card"><h3>إرشادات المجتمع</h3><ul><li>احترمي اختلاف الآراء.</li><li>اكتبي مراجعات مبنية على تجربتك.</li><li>تجنبي حرق الأحداث دون تنبيه.</li><li>لا تشاركي بياناتك الشخصية.</li></ul></section></aside></div></section>}
      {(page === "workspace" || page === "shelves" || page === "community") && <Workspace user={current} initialTab={page === "shelves" ? "shelf" : "community"} />}
      {page === "security" && <section className="auth-panel security-card"><div className="section-eyebrow">ACCOUNT SECURITY</div><h2>الأمان وتغيير كلمة المرور</h2><p className="panel-description">الحساب: {current.email} · {roleName(current.role)}</p>{!changeCodeRequested ? <form onSubmit={requestChange}>{passField(currentPassword, setCurrentPassword, "كلمة المرور الحالية", "current-password")}<button className="primary-button" disabled={busy}>إرسال كود التحقق</button></form> : <form onSubmit={confirmChange}><label className="field"><span>كود التحقق (6 أرقام)</span><input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} required/></label>{passField(newPassword, setNewPassword, "كلمة المرور الجديدة")}<button className="primary-button" disabled={busy || code.length !== 6}>تأكيد تغيير كلمة المرور</button></form>}{msg}<button className="text-button" onClick={() => setPage("home")}>العودة للتطبيق</button></section>}
    </main><footer className="site-footer"><span>© 2026 BOOKVERSE</span><span>READ · DISCOVER · CONNECT</span></footer>
  </main>;
}
