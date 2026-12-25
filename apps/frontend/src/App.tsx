import { useEffect, useState } from "react";
import { api, apiAvailable, session } from "./api";
import { useRoute, go } from "./router";
import { isReader, type User } from "./types";
import Account from "./pages/Account";
import Approvals from "./pages/Approvals";
import { AcceptInvite, Forgot, Login, Register, VerifyEmail } from "./pages/Auth";
import Books from "./pages/Books";
import Cart from "./pages/Cart";
import Community from "./pages/Community";
import Fair from "./pages/Fair";
import Orders from "./pages/Orders";
import Privacy from "./pages/Privacy";
import Publisher from "./pages/Publisher";
import Shelves from "./pages/Shelves";
import Notifications from "./components/Notifications";

type Theme = "light" | "dark";
const savedTheme = (): Theme => {
  try {
    const saved = localStorage.getItem("bookverse_theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    /* storage blocked */
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

function links(user: User | null): [string, string][] {
  const fair: [string, string] = ["/", "المعرض"];
  if (!user) return [fair, ["/books", "الكتب"]];
  if (user.role === "owner") return [fair, ["/approvals", "الاعتمادات"], ["/community", "المجتمع"]];
  if (!isReader(user))
    return [
      fair,
      ["/orders", "الطلبات"],
      ["/publisher", "الدار"],
      ["/books", "الكتب"],
      ["/community", "المجتمع"],
    ];
  return [
    fair,
    ["/books", "الكتب"],
    ["/shelves", "رفوفي"],
    ["/cart", "السلة"],
    ["/orders", "طلباتي"],
    ["/community", "المجتمع"],
    ["/publisher", "دار النشر"],
  ];
}

export default function App() {
  const { path, params } = useRoute();
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(() => apiAvailable && session.get() !== null);
  const [flash, setFlash] = useState("");
  const [theme, setTheme] = useState(savedTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("bookverse_theme", theme);
    } catch {
      /* storage blocked */
    }
  }, [theme]);

  useEffect(() => {
    if (!checking) return;
    api<{ data: { user: User } }>("/auth/me")
      .then((r) => setUser(r.data.user))
      .catch((e) => {
        if (e.status === 401) session.clear();
        setFlash(e.status === 401 ? "انتهت الجلسة. سجّل الدخول مرة أخرى." : e.message);
      })
      .finally(() => setChecking(false));
  }, [checking]);

  const signOut = (message = "") => {
    session.clear();
    setUser(null);
    setFlash(message);
    go("/login");
  };

  function page() {
    const token = params.get("token") ?? "";
    switch (path) {
      case "/":
        return <Fair />;
      case "/books":
        return <Books user={user} />;
      case "/privacy":
        return <Privacy />;
      case "/login":
        return (
          <Login
            onLogin={(u) => {
              setUser(u);
              setFlash("");
            }}
          />
        );
      case "/register":
        return <Register />;
      case "/forgot":
        return <Forgot />;
      case "/verify-email":
        return <VerifyEmail token={token} />;
      case "/accept-invite":
        return <AcceptInvite token={token} />;
    }
    const member: Record<string, ((u: User) => JSX.Element) | undefined> = {
      "/shelves": (u) => (isReader(u) ? <Shelves /> : <NotFound />),
      "/cart": (u) => (isReader(u) ? <Cart /> : <NotFound />),
      "/orders": (u) => <Orders user={u} />,
      "/community": (u) => <Community user={u} />,
      "/publisher": (u) => <Publisher user={u} />,
      "/approvals": (u) => (u.role === "owner" ? <Approvals /> : <NotFound />),
      "/account": (u) => <Account user={u} onSignedOut={signOut} />,
    };
    const view = member[path];
    if (!view) return <NotFound />;
    return user ? (
      view(user)
    ) : (
      <p>
        هذه الصفحة تحتاج إلى <a href="#/login">تسجيل الدخول</a>.
      </p>
    );
  }

  return (
    <div className="shell">
      <button className="skip" onClick={() => document.getElementById("content")?.focus()}>
        تجاوز إلى المحتوى
      </button>
      <header className="masthead">
        <a className="brand" href="#/">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={34} />
          <bdi>BOOKVERSE</bdi>
        </a>
        <nav aria-label="أقسام الموقع">
          {links(user).map(([to, name]) => (
            <a key={to} href={`#${to}`} aria-current={path === to ? "page" : undefined}>
              {name}
            </a>
          ))}
        </nav>
        <div className="tools">
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? "وضع فاتح" : "وضع داكن"}
          </button>
          {user ? (
            <>
              <a href="#/account" aria-current={path === "/account" ? "page" : undefined}>
                {user.name.split(" ")[0]}
              </a>
              <button onClick={() => signOut()}>خروج</button>
            </>
          ) : (
            <a href="#/login">دخول</a>
          )}
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        {flash && (
          <p className="notice" role="status">
            {flash}
          </p>
        )}
        {user && <Notifications />}
        {checking ? (
          <p className="quiet" role="status">
            جارٍ التحقق من الجلسة…
          </p>
        ) : (
          <div key={path}>{page()}</div>
        )}
      </main>
      <footer>
        <span>BOOKVERSE، مشروع مستقل لزوار معرض القاهرة للكتاب. © {new Date().getFullYear()}</span>
        <a href="#/privacy">الخصوصية والشروط</a>
      </footer>
    </div>
  );
}

function NotFound() {
  return (
    <>
      <h1>الصفحة غير موجودة</h1>
      <p>
        <a href="#/">ارجع إلى صفحة المعرض</a>
      </p>
    </>
  );
}
