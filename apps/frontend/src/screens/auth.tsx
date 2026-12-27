import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api, isDemo, setToken, upload } from "../lib/api";
import { go, useAction, useApp, useData, type Me } from "../lib/app";
import { hallName, lang, num, switchLang, tr, categoryOptions } from "../lib/i18n";
import {
  Area,
  Back,
  Check,
  Chips,
  Field,
  Plate,
  Select,
  Shelf,
  Skeleton,
  Steps,
  Title,
  toggle,
  Toggle,
} from "../ui/kit";

/** Sends the form's work once, even on double taps. */
function Form({ onSubmit, children }: { onSubmit(): void; children: ReactNode }) {
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {children}
    </form>
  );
}

function useSignIn() {
  const { setMe } = useApp();
  return (result: { token?: string; user?: Me; verify?: string; twoStep?: string }, next = "/") => {
    sessionStorage.setItem("bv.entered", "1");
    if (result.verify) return go(`/verify?email=${encodeURIComponent(result.verify)}&next=${encodeURIComponent(next)}`);
    if (result.twoStep)
      return go(`/verify?email=${encodeURIComponent(result.twoStep)}&next=${encodeURIComponent(next)}&mode=login`);
    setToken(result.token!);
    setMe(result.user!);
    go(result.user!.role === "admin" && next === "/" ? "/admin" : next);
  };
}

export function Login() {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const signIn = useSignIn();
  const { busy, run } = useAction();
  const { setMe, refresh } = useApp();
  const demo = (email: string) =>
    run(async () => {
      if (isDemo) {
        const { DEMO_PASSWORD } = await import("../lib/demo");
        signIn(await api("POST", "/auth/login", { login: email, password: DEMO_PASSWORD }));
      } else {
        const as = email.startsWith("owner@") ? "admin" : email.startsWith("reader@") ? "reader" : email.startsWith("author@") ? "author" : email.startsWith("staff@") ? "staff" : "owner";
        signIn(await api("POST", "/auth/try", { as }));
      }
    });
  return (
    <main className="auth">
      <div className="topbar">
        <a className="link" href="#/accessibility">
          {tr("وضع ذوي الهمم", "Accessibility mode")}
        </a>
        <button className="iconbtn lang" onClick={switchLang}>
          {lang === "ar" ? "EN" : "ع"}
        </button>
      </div>
      <div className="center">
        <Shelf gap />
      </div>
      <h1 className="brand">BOOKVERSE</h1>
      <p>{tr("ابحث عن كتابك، واعرف طريقك إليه داخل المعرض.", "Find your book and your way to it at the fair.")}</p>
      <Form onSubmit={() => run(async () => signIn(await api("POST", "/auth/login", { login, password })))}>
        <Field
          label={tr("البريد أو رقم الموبايل", "Email or mobile")}
          value={login}
          onChange={setLogin}
          autoComplete="username"
          required
        />
        <Field
          label={tr("كلمة السر", "Password")}
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          required
        />
        <button className="btn" disabled={busy}>
          {tr("تسجيل الدخول", "Sign in")}
        </button>
      </Form>
      <a className="link" href="#/forgot">
        {tr("نسيت كلمة السر؟", "Forgot your password?")}
      </a>
      <a className="btn ghost" href="#/join">
        {tr("إنشاء حساب جديد", "Create an account")}
      </a>
      <p className="center">
        <a className="link" href="#/" onClick={() => {
          setToken("");
          setMe(null);
          sessionStorage.setItem("bv.entered", "1");
          refresh();
        }}>
          {tr("الدخول كزائر", "Continue as guest")}
        </a>
        <br />
        <small>{tr("بحث وخريطة بس، من غير حجز", "Search and map only, no reservations")}</small>
      </p>
      <div className="box dashed">
        <b>{tr("جرّب بحساب جاهز", "Try a ready account")}</b>
        <div className="chips">
          {[
            ["reader", tr("قارئة", "Reader")],
            ["author", tr("كاتب", "Author")],
            ["publisher", tr("دار نشر", "Publisher")],
            ["staff", tr("عامل الدار", "Staff")],
            ["owner", tr("أدمن (عرض)", "Admin (view)")],
          ].map(([id, name]) => (
            <button key={id} className="chip" disabled={busy} onClick={() => demo(`${id}@demo.bookverse`)}>
              {name}
            </button>
          ))}
        </div>
      </div>
      <p className="center">
        <a className="link" href="#/privacy">
          {tr("الخصوصية والشروط", "Privacy and terms")}
        </a>
      </p>
    </main>
  );
}

export function Join() {
  const { me } = useApp();
  const roles = [
    [
      "/signup/reader",
      tr("قارئ", "Reader"),
      tr("ابحث عن كتب المعرض، واحفظ أمنياتك ورفوفك.", "Search the fair, keep a wishlist and shelves."),
      "",
    ],
    [
      "/signup/publisher",
      tr("دار نشر", "Publisher"),
      tr("أدِر كتالوج دارك، وأجنحتها وفروعها.", "Manage your catalogue, booths and branches."),
      tr("يحتاج مراجعة قبل التفعيل", "Reviewed before activation"),
    ],
    [
      "/staff",
      tr("عامل في دار نشر", "Publisher staff"),
      tr("انضم لدار موجودة بكود دعوة من صاحبها.", "Join with an invite code from the owner."),
      "",
    ],
    [
      "/author-apply",
      tr("كاتب", "Author"),
      tr("انشر في المجتمع، وأعلن عن حفلات التوقيع.", "Post in the community and announce signings."),
      tr("يبدأ بحساب قارئ ويتفعّل على طول", "Starts as a reader account"),
    ],
  ];
  return (
    <main>
      <Back />
      <Title note={tr("اختر نوع حسابك.", "Choose your kind of account.")}>{tr("أنت مين؟", "Who are you?")}</Title>
      {roles.map(([to, name, about, note]) => (
        <a
          key={to}
          className="box"
          href={`#${to === "/author-apply" && !me ? "/signup/reader?next=/author-apply" : to}`}
        >
          <h3>{name}</h3>
          <span>{about}</span>
          {note && (
            <>
              <br />
              <small>{note}</small>
            </>
          )}
        </a>
      ))}
      <p className="center">
        {tr("عندك حساب؟", "Have an account?")} <a href="#/login">{tr("تسجيل الدخول", "Sign in")}</a>
      </p>
    </main>
  );
}

export function SignupReader({ next }: { next: string }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });
  const { busy, run } = useAction();
  const signIn = useSignIn();
  return (
    <main>
      <Back />
      <Title note={tr("الخطوة ١ من ٣", "Step 1 of 3")}>{tr("حساب قارئ", "Reader account")}</Title>
      <Steps step={1} of={3} />
      <Form
        onSubmit={() =>
          run(async () =>
            signIn(
              await api("POST", "/auth/register", { ...form, role: "reader" }),
              `/welcome?next=${encodeURIComponent(next)}`,
            ),
          )
        }
      >
        <Field
          label={tr("الاسم", "Name")}
          value={form.name}
          onChange={set("name")}
          placeholder={tr("اسمك كما تحب أن يظهر", "The name others will see")}
          required
          minLength={2}
          autoComplete="name"
        />
        <Field
          label={tr("البريد الإلكتروني", "Email")}
          type="email"
          value={form.email}
          onChange={set("email")}
          placeholder="name@mail.com"
          required
          autoComplete="email"
        />
        <Field
          label={tr("رقم الموبايل (اختياري)", "Mobile (optional)")}
          type="tel"
          value={form.phone}
          onChange={set("phone")}
          placeholder="01XXXXXXXXX"
          autoComplete="tel"
        />
        <Field
          label={tr("كلمة السر", "Password")}
          type="password"
          value={form.password}
          onChange={set("password")}
          hint={tr("٨ أحرف على الأقل", "At least 8 characters")}
          minLength={8}
          required
          autoComplete="new-password"
        />
        <button className="btn" disabled={busy}>
          {tr("التالي", "Next")}
        </button>
        <p className="center">
          <small>
            {tr("بالمتابعة أنت توافق على", "By continuing you accept the")}{" "}
            <a href="#/privacy">{tr("الشروط وسياسة الخصوصية", "terms and privacy policy")}</a>.
          </small>
        </p>
      </Form>
    </main>
  );
}

export function Welcome({ next }: { next: string }) {
  const { me, setMe } = useApp();
  const [step, setStep] = useState(2);
  const [interests, setInterests] = useState<string[]>(me?.interests ?? []);
  const [consents, setConsents] = useState(me?.consents ?? { recommend: false, stats: false });
  const { busy, run } = useAction();
  const save = (body: object, then: () => void) =>
    run(async () => {
      setMe(await api("PATCH", "/me", body));
      then();
    });
  if (step === 2)
    return (
      <main>
        <Back />
        <Title
          note={tr(
            "الخطوة ٢ من ٣. اختر ٣ موضوعات على الأقل لترشيح كتب تناسبك.",
            "Step 2 of 3. Pick at least 3 topics.",
          )}
        >
          {tr("ما الذي تحب قراءته؟", "What do you like to read?")}
        </Title>
        <Steps step={2} of={3} />
        <Chips
          options={categoryOptions()}
          selected={interests}
          onToggle={(id) => setInterests(toggle(interests, id))}
        />
        <p className="muted">
          {tr(`اخترت ${num(interests.length)} من ٣ على الأقل`, `${interests.length} of at least 3`)}
        </p>
        <button
          className="btn"
          disabled={busy || interests.length < 3}
          onClick={() => save({ interests }, () => setStep(3))}
        >
          {tr("التالي", "Next")}
        </button>
        <p className="center">
          <button className="link" onClick={() => setStep(3)}>
            {tr("تخطي الآن", "Skip")}
          </button>
        </p>
      </main>
    );
  return (
    <main>
      <Back />
      <Title note={tr("الخطوة ٣ من ٣", "Step 3 of 3")}>{tr("بياناتك", "Your data")}</Title>
      <Steps step={3} of={3} />
      <p>
        {tr(
          "حدّد اللي تحب نستخدمه. تقدر تغيّر اختيارك من الإعدادات.",
          "Choose what we may use. You can change this in settings.",
        )}
      </p>
      <Toggle
        label={tr("استخدام نشاطي لترشيح الكتب", "Use my activity for recommendations")}
        note={tr("البحث وما تحفظه وتقيّمه", "Searches, saves and ratings")}
        checked={consents.recommend}
        onChange={(recommend) => setConsents({ ...consents, recommend })}
      />
      <Toggle
        label={tr("إحصاءات مجهولة الهوية", "Anonymous statistics")}
        note={tr("من غير اسمك أو بياناتك الشخصية", "Without your name or personal data")}
        checked={consents.stats}
        onChange={(stats) => setConsents({ ...consents, stats })}
      />
      <button className="btn" disabled={busy} onClick={() => save({ consents }, () => go(next))}>
        {tr("ابدأ", "Start")}
      </button>
    </main>
  );
}

export function Verify({ email, next, login = false }: { email: string; next: string; login?: boolean }) {
  const [code, setCode] = useState("");
  const { busy, run } = useAction();
  const signIn = useSignIn();
  return (
    <main>
      <Back />
      <Title note={tr(`بعتنا كود من ٦ أرقام على ${email}`, `We sent a 6-digit code to ${email}`)}>
        {login ? tr("خطوة تأكيد الدخول", "Confirm sign-in") : tr("تأكيد البريد", "Confirm your email")}
      </Title>
      <Form onSubmit={() => run(async () => signIn(await api("POST", login ? "/auth/two-step" : "/auth/verify", { email, code }), next))}>
        <Field
          label={tr("الكود", "Code")}
          value={code}
          onChange={setCode}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
        />
        <button className="btn" disabled={busy}>
          {tr("تأكيد", "Confirm")}
        </button>
      </Form>
      {!login && (
      <button
        className="link"
        disabled={busy}
        onClick={() => run(() => api("POST", "/auth/resend", { email }), tr("بعتنا كود جديد.", "A new code was sent."))}
      >
        {tr("ابعت الكود تاني", "Resend code")}
      </button>
      )}
    </main>
  );
}

export function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const { busy, run } = useAction();
  return (
    <main>
      <Back />
      <Title note={tr("اكتب بريدك، ونبعتلك كود لتعيين كلمة سر جديدة.", "Enter your email to get a reset code.")}>
        {tr("نسيت كلمة السر؟", "Forgot your password?")}
      </Title>
      {!sent ? (
        <Form
          onSubmit={() =>
            run(async () => {
              await api("POST", "/auth/forgot", { email });
              setSent(true);
            })
          }
        >
          <Field
            label={tr("البريد الإلكتروني", "Email")}
            type="email"
            value={email}
            onChange={setEmail}
            hint={tr("الكود صالح ١٥ دقيقة.", "Valid for 15 minutes.")}
            required
          />
          <button className="btn" disabled={busy}>
            {tr("ابعت الكود", "Send code")}
          </button>
        </Form>
      ) : (
        <Form
          onSubmit={() =>
            run(
              async () => {
                await api("POST", "/auth/reset", { email, code, password });
                go("/login");
              },
              tr("اتغيرت كلمة السر.", "Password changed."),
            )
          }
        >
          <Field
            label={tr("الكود", "Code")}
            value={code}
            onChange={setCode}
            inputMode="numeric"
            maxLength={6}
            required
          />
          <Field
            label={tr("كلمة السر الجديدة", "New password")}
            type="password"
            value={password}
            onChange={setPassword}
            minLength={8}
            required
          />
          <button className="btn" disabled={busy}>
            {tr("حفظ", "Save")}
          </button>
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => run(() => api("POST", "/auth/forgot", { email }), tr("بعتنا كود جديد.", "A new code was sent."))}
          >
            {tr("ابعت الكود تاني", "Resend code")}
          </button>
        </Form>
      )}
      <p className="center">
        <a className="link" href="#/login">
          {tr("رجوع لتسجيل الدخول", "Back to sign in")}
        </a>
      </p>
    </main>
  );
}

const permissionNames = (): Record<string, string> => ({
  availability: tr("تحديث توفر الكتب", "Update availability"),
  orders: tr("استقبال وتسليم الحجوزات", "Handle reservations"),
  books: tr("إضافة وتعديل الكتب", "Add and edit books"),
  import: tr("رفع ملف Excel", "Import Excel files"),
  offers: tr("العروض والخصومات", "Offers"),
  posts: tr("النشر والفعاليات باسم الدار", "Posts and events for the publisher"),
  stats: tr("رؤية الإحصاءات", "See statistics"),
});
export { permissionNames };

export function StaffJoin() {
  const [code, setCode] = useState("");
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "" });
  const [invite, setInvite] = useState<any>(null);
  const { busy, run } = useAction();
  const signIn = useSignIn();
  const clean = code.replace(/[^a-z0-9]/gi, "");
  useEffect(() => {
    setInvite(null);
    if (clean.length === 6)
      api("GET", `/invites/${clean}`).then(setInvite, (e: Error) => setInvite({ error: e.message }));
  }, [clean]);
  return (
    <main>
      <Back />
      <Title note={tr("اكتب الكود اللي وصلك من صاحب الدار.", "Enter the code from the publisher owner.")}>
        {tr("الانضمام لدار نشر", "Join a publisher")}
      </Title>
      <Field
        label={tr("كود الدعوة", "Invite code")}
        value={code}
        onChange={(v) => setCode(v.toUpperCase())}
        placeholder="XK4-29P"
        maxLength={7}
        dir="ltr"
      />
      {invite?.error && (
        <p className="bad" role="alert">
          {invite.error}
        </p>
      )}
      {invite?.publisher && (
        <Form
          onSubmit={() => run(async () => signIn(await api("POST", `/invites/${clean}/join`, form), "/house/orders"))}
        >
          <div className="box">
            <h3>{invite.publisher}</h3>
            {invite.booth && (
              <small>
                {hallName(invite.booth.hall)}، {tr("جناح", "booth")} {invite.booth.code}
              </small>
            )}
            <ul>
              {invite.permissions.map((p: string) => (
                <li key={p}>{permissionNames()[p]}</li>
              ))}
            </ul>
          </div>
          <Field
            label={tr("اسمك", "Your name")}
            value={form.name}
            onChange={(name) => setForm({ ...form, name })}
            required
            minLength={2}
          />
          <Field
            label={tr("البريد الإلكتروني", "Email")}
            type="email"
            value={form.email}
            onChange={(email) => setForm({ ...form, email })}
            required
          />
          <Field
            label={tr("كلمة السر", "Password")}
            type="password"
            value={form.password}
            onChange={(password) => setForm({ ...form, password })}
            minLength={8}
            required
          />
          <Field
            label={tr("رقم الموبايل", "Mobile")}
            type="tel"
            value={form.phone}
            onChange={(phone) => setForm({ ...form, phone })}
            placeholder="01XXXXXXXXX"
            required
          />
          <button className="btn" disabled={busy}>
            {tr("انضم للدار", "Join")}
          </button>
        </Form>
      )}
    </main>
  );
}

/** Publisher registration. Each step is saved on the server so it can be finished later. */
export function SignupPublisher() {
  const { me } = useApp();
  return me?.role === "publisher_owner" ? <PublisherSteps /> : <PublisherAccount />;
}

function PublisherAccount() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });
  const { busy, run } = useAction();
  const signIn = useSignIn();
  return (
    <main>
      <Back />
      <Title note={tr("الخطوة ١ من ٤. بيانات المسؤول عن الدار.", "Step 1 of 4. The person responsible.")}>
        {tr("حساب دار نشر", "Publisher account")}
      </Title>
      <Steps step={1} of={4} />
      <Form
        onSubmit={() =>
          run(async () =>
            signIn(await api("POST", "/auth/register", { ...form, role: "publisher_owner" }), "/signup/publisher"),
          )
        }
      >
        <Field label={tr("اسم المسؤول", "Your name")} value={form.name} onChange={set("name")} required minLength={2} />
        <Field
          label={tr("البريد الإلكتروني", "Email")}
          type="email"
          value={form.email}
          onChange={set("email")}
          required
        />
        <Field
          label={tr("رقم الموبايل", "Mobile")}
          type="tel"
          value={form.phone}
          onChange={set("phone")}
          required
          pattern="\+?\d{8,15}"
        />
        <Field
          label={tr("كلمة السر", "Password")}
          type="password"
          value={form.password}
          onChange={set("password")}
          minLength={8}
          required
          hint={tr("٨ أحرف على الأقل", "At least 8 characters")}
        />
        <button className="btn" disabled={busy}>
          {tr("التالي", "Next")}
        </button>
      </Form>
    </main>
  );
}

function PublisherSteps() {
  const { data: house } = useData("/house");
  const [step, setStep] = useState(0);
  if (!house)
    return (
      <main>
        <Skeleton />
      </main>
    );
  if (house.status === "pending" || house.status === "approved") return <ReviewStatus house={house} />;
  const current = step || (!house.about ? 2 : !house.booths.length ? 3 : 4);
  return (
    <main>
      <Back />
      {house.status === "rejected" && (
        <div className="box" role="alert">
          <b className="bad">{tr("الطلب محتاج تعديل", "Changes needed")}</b>
          <p>{house.reason}</p>
        </div>
      )}
      <Title note={tr(`الخطوة ${num(current)} من ٤`, `Step ${current} of 4`)}>
        {current === 2
          ? tr("بيانات الدار", "Publisher details")
          : current === 3
            ? tr("أجنحة الدار وفروعها", "Booths and branches")
            : tr("المستندات", "Documents")}
      </Title>
      <Steps step={current} of={4} />
      {current === 2 && <HouseDetails house={house} done={() => setStep(3)} />}
      {current === 3 && (
        <>
          <Booths house={house} />
          <button className="btn" disabled={!house.booths.length} onClick={() => setStep(4)}>
            {tr("التالي", "Next")}
          </button>
          <button className="link" onClick={() => setStep(2)}>
            {tr("تعديل بيانات الدار", "Edit details")}
          </button>
        </>
      )}
      {current === 4 && (
        <>
          <Documents />
          <button className="link" onClick={() => setStep(3)}>
            {tr("تعديل الأجنحة", "Edit booths")}
          </button>
        </>
      )}
    </main>
  );
}

export function HouseDetails({ house, done }: { house: any; done(): void }) {
  const [form, setForm] = useState({
    name: house.name,
    nameEn: house.nameEn,
    country: house.country,
    city: house.city,
    about: house.about,
    specialties: house.specialties as string[],
    phone: house.phone || "",
    email: house.email,
  });
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });
  const { busy, run } = useAction();
  return (
    <Form
      onSubmit={() =>
        run(
          async () => {
            await api("PATCH", "/house", form);
            done();
          },
          tr("اتحفظ.", "Saved."),
        )
      }
    >
      <Field label={tr("اسم الدار", "Name (Arabic)")} value={form.name} onChange={set("name")} required minLength={2} />
      <Field label={tr("الاسم بالإنجليزية", "Name (English)")} value={form.nameEn} onChange={set("nameEn")} dir="ltr" />
      <div className="pair">
        <Field label={tr("البلد", "Country")} value={form.country} onChange={set("country")} required />
        <Field label={tr("المدينة", "City")} value={form.city} onChange={set("city")} required />
      </div>
      <Area
        label={tr("نبذة عن الدار", "About")}
        value={form.about}
        onChange={set("about")}
        max={600}
        placeholder={tr("ماذا تنشر الدار؟", "What do you publish?")}
        required
      />
      <label>{tr("تخصصات الدار", "Specialties")}</label>
      <Chips
        options={categoryOptions()}
        selected={form.specialties}
        onToggle={(id) => setForm({ ...form, specialties: toggle(form.specialties, id) })}
      />
      <Field
        label={tr("هاتف الجناح", "Booth phone")}
        type="tel"
        value={form.phone}
        onChange={set("phone")}
        required
        pattern="\+?\d{6,15}"
      />
      <Field
        label={tr("بريد الدار", "Publisher email")}
        type="email"
        value={form.email}
        onChange={set("email")}
        required
      />
      <button className="btn" disabled={busy}>
        {tr("حفظ", "Save")}
      </button>
    </Form>
  );
}

export function Booths({ house }: { house: any }) {
  const { data: free } = useData<{ hall: string; codes: string[] }[]>("/house/free-booths");
  const [form, setForm] = useState({ name: "", hall: "1", code: "" });
  const [note, setNote] = useState("");
  const { busy, run } = useAction();
  const codes = free?.find((h) => h.hall === form.hall)?.codes ?? [];
  const locked = house.status === "approved";
  return (
    <>
      {house.booths.map((b: any) => (
        <div className="box flex" key={b.id}>
          <Plate hall={b.hall} code={b.code} />
          <div className="grow">
            <h3>{b.name}</h3>
            <small>{hallName(b.hall)}</small>
          </div>
          {!locked && (
            <button className="link bad" onClick={() => run(() => api("DELETE", `/house/booths/${b.id}`))}>
              {tr("إزالة", "Remove")}
            </button>
          )}
        </div>
      ))}
      {!locked && (
        <Form
          onSubmit={() =>
            run(async () => {
              await api("POST", "/house/booths", { ...form, code: form.code || codes[0] });
              setForm({ ...form, name: "", code: "" });
            })
          }
        >
          <h2>{tr("إضافة جناح أو فرع", "Add a booth or branch")}</h2>
          <Field
            label={tr("اسم الجناح", "Label")}
            value={form.name}
            onChange={(name) => setForm({ ...form, name })}
            placeholder={tr("الجناح الرئيسي", "Main booth")}
            required
          />
          <div className="pair">
            <Select
              label={tr("الصالة", "Hall")}
              value={form.hall}
              onChange={(hall) => setForm({ ...form, hall, code: "" })}
              options={(free ?? []).map((h) => [h.hall, hallName(h.hall)])}
            />
            <Select
              label={tr("رقم الجناح (المتاح فقط)", "Booth (free only)")}
              value={form.code || codes[0] || ""}
              onChange={(code) => setForm({ ...form, code })}
              options={codes.map((c) => [c, c])}
            />
          </div>
          <button className="btn ghost" disabled={busy || !codes.length}>
            {tr("إضافة", "Add")}
          </button>
        </Form>
      )}
      <details>
        <summary>
          {locked ? tr("طلب تغيير الجناح", "Request a booth change") : tr("مش لاقي جناحي", "My booth is not listed")}
        </summary>
        <Area
          label={tr("اكتب رقم الصالة والجناح", "Hall and booth details")}
          value={note}
          onChange={setNote}
          max={300}
        />
        <button
          className="btn ghost"
          disabled={busy || !note.trim()}
          onClick={() =>
            run(
              async () => {
                await api("POST", "/house/booth-request", { note });
                setNote("");
              },
              tr("وصل طلبك للإدارة.", "Sent to the administrator."),
            )
          }
        >
          {tr("إرسال للإدارة", "Send")}
        </button>
      </details>
    </>
  );
}

function Documents() {
  const [files, setFiles] = useState<Record<string, { id: string; name: string }>>({});
  const [rights, setRights] = useState(false);
  const [terms, setTerms] = useState(false);
  const { busy, run } = useAction();
  const pick = (kind: string, label: string) => (
    <div className={`box ${files[kind] ? "" : "dashed"}`}>
      <label>
        <b>{label}</b>
        <br />
        <small>{files[kind]?.name ?? tr("PDF أو صورة، حتى ٣ ميجا", "PDF or image, up to 3 MB")}</small>
        <input
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file)
              void run(async () => {
                const saved = await upload("doc", file);
                setFiles((f) => ({ ...f, [kind]: saved }));
              });
          }}
        />
      </label>
    </div>
  );
  return (
    <>
      <p className="muted">{tr("تظهر للإدارة فقط.", "Seen by the administrator only.")}</p>
      {pick("license", tr("سجل تجاري أو ترخيص نشر", "Commercial register or publishing licence"))}
      {pick("idCard", tr("صورة بطاقة المسؤول", "ID card of the person responsible"))}
      {isDemo && (
        <p className="bad">
          <small>
            {tr("نسخة تجريبية: ارفع ملفاً عادياً، لا ترفع مستندات حقيقية.", "Demo: do not upload real documents.")}
          </small>
        </p>
      )}
      <Check checked={rights} onChange={setRights}>
        {tr("أقرّ بأن الدار تملك حقوق الكتب التي ستضيفها", "The publisher owns the rights to the books it adds")}
      </Check>
      <Check checked={terms} onChange={setTerms}>
        {tr("أوافق على الشروط وسياسة الخصوصية", "I accept the terms and privacy policy")}
      </Check>
      <button
        className="btn"
        disabled={busy || !files.license || !files.idCard || !rights || !terms}
        onClick={() =>
          run(() => api("POST", "/house/submit", { license: files.license.id, idCard: files.idCard.id, rights, terms }))
        }
      >
        {tr("إرسال للمراجعة", "Send for review")}
      </button>
    </>
  );
}

export function ReviewStatus({ house }: { house: any }) {
  const approved = house.status === "approved";
  return (
    <main>
      <Back />
      <Title note={house.name}>
        {approved ? tr("حسابك مفعّل", "Your account is active") : tr("وصلنا طلبك", "We received your request")}
      </Title>
      <ol className="steps-list">
        <li>{tr("تم استلام الطلب", "Request received")}</li>
        <li>
          <b>{tr("المراجعة", "Review")}</b>
        </li>
        <li>{tr("التفعيل، وهيوصلك بريد وإشعار", "Activation, with an email and a notification")}</li>
      </ol>
      {approved && (
        <a className="btn" href="#/house">
          {tr("افتح لوحة الدار", "Open the dashboard")}
        </a>
      )}
    </main>
  );
}

export function AuthorApply() {
  const { me, setMe } = useApp();
  const { data: existing } = useData(me ? "/author-application" : null);
  const [form, setForm] = useState({ penName: "", bio: "", works: "", link: "" });
  const set = (key: keyof typeof form) => (value: string) => setForm({ ...form, [key]: value });
  const { busy, run } = useAction();
  if (!me) return <Join />;
  return (
    <main>
      <Back />
      <Title note={tr(`بتتقدم بحسابك: ${me.email}`, `Applying as ${me.email}`)}>
        {tr("حساب كاتب", "Author account")}
      </Title>
      {me.isAuthor ? (
        <p className="ok">{tr("حسابك حساب كاتب بالفعل.", "You are already an author.")}</p>
      ) : existing?.status === "pending" ? (
        <p>{tr("طلبك تحت المراجعة.", "Your request is being reviewed.")}</p>
      ) : (
        <Form
          onSubmit={() =>
            run(async () => {
              await api("POST", "/author-application", form);
              setMe(await api("GET", "/me"));
            }, tr("الحساب اتفعّل.", "Your account is active."))
          }
        >
          {existing?.status === "rejected" && <p className="bad">{existing.reason}</p>}
          <Field
            label={tr("الاسم الأدبي", "Pen name")}
            value={form.penName}
            onChange={set("penName")}
            hint={tr("الاسم الذي يظهر على كتبك", "As printed on your books")}
            required
          />
          <Area label={tr("نبذة عنك", "About you")} value={form.bio} onChange={set("bio")} max={400} required />
          <Area
            label={tr("أعمالك المنشورة ودور نشرها", "Published works and publishers")}
            value={form.works}
            onChange={set("works")}
            max={600}
            required
          />
          <Field
            label={tr("رابط للتحقق (اختياري)", "Verification link (optional)")}
            type="url"
            value={form.link}
            onChange={set("link")}
            placeholder="https://"
          />
          <button className="btn" disabled={busy}>
            {tr("تفعيل الحساب", "Activate")}
          </button>
        </Form>
      )}
    </main>
  );
}
