import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api, hasSession, isDemo, setToken } from "./lib/api";
import { AppContext, defaultAccess, useRoute, useStored, type Me, type Spot } from "./lib/app";
import { tr } from "./lib/i18n";
import { Admin } from "./screens/admin";
import { Assistant, Scan } from "./screens/assistant";
import {
  AuthorApply,
  Forgot,
  Join,
  Login,
  SignupPublisher,
  SignupReader,
  StaffJoin,
  Verify,
  Welcome,
} from "./screens/auth";
import { AuthorScreen, Community, Events, PostScreen, Signing } from "./screens/community";
import { BookScreen, Home, MapScreen, PublisherScreen, SearchScreen } from "./screens/fair";
import {
  Accessibility,
  Cart,
  Notifications,
  Orders,
  Profile,
  Rate,
  Settings,
  SharedList,
  Shelves,
  Tickets,
  Wishlist,
} from "./screens/mine";
import { Privacy } from "./screens/privacy";
import {
  BookForm,
  BoothProfile,
  Catalogue,
  Dashboard,
  EventForm,
  HouseAssistant,
  HouseGate,
  HouseOrders,
  Import,
  Offers,
  Team,
} from "./screens/publisher";
import { Reader } from "./screens/reader";
import { Icon } from "./ui/icons";
import { Skeleton } from "./ui/kit";

function Nav({ me, path }: { me: Me | null; path: string }) {
  const can = (p: string) => me?.role === "publisher_owner" || me?.permissions.includes(p as never);
  const settings = ["/settings", "gear", tr("الإعدادات", "Settings")];
  const items =
    me?.role === "publisher_owner" || me?.role === "publisher_staff"
      ? [
          (me.role === "publisher_owner" || can("stats")) && ["/house", "chart", tr("لوحتي", "Dashboard")],
          (can("books") || can("availability") || can("import")) && [
            "/house/catalogue",
            "shelf",
            tr("الكتالوج", "Catalogue"),
          ],
          can("orders") && ["/house/orders", "orders", tr("الطلبات", "Orders")],
          can("books") && ["/house/assistant", "chat", tr("المساعد", "Assistant")],
          settings,
        ]
      : [
          ["/", "map", tr("المعرض", "Fair")],
          ["/shelves", "shelf", tr("رفوفي", "Shelves")],
          ["/assistant", "chat", tr("المساعد", "Assistant")],
          ["/community", "people", tr("المجتمع", "Community")],
          settings,
        ];
  const current = (to: string) =>
    to === "/"
      ? ["/", "/search", "/map"].includes(path) || path.startsWith("/book/")
      : to === "/house"
        ? path === "/house"
        : path.startsWith(to);
  return (
    <nav className="nav" aria-label={tr("التنقل", "Navigation")}>
      {(items.filter(Boolean) as string[][]).map(([to, icon, text]) => (
        <a key={to} href={`#${to}`} aria-current={current(to) ? "page" : undefined}>
          <Icon name={icon} />
          {text}
        </a>
      ))}
    </nav>
  );
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(!hasSession());
  const [message, setMessage] = useState("");
  const [mail, setMail] = useState("");
  const [version, setVersion] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [access] = useStored("bv.access", defaultAccess);
  const [spot] = useStored<Spot>("bv.spot", null);
  const route = useRoute();
  const toast = useCallback((text: string) => setMessage(text), []);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (isDemo) void import("./lib/demo").then((d) => d.listenDemoMail((body) => setMail(body)));
    if (hasSession())
      api<Me>("GET", "/me")
        .then(setMe, () => setToken(""))
        .finally(() => setReady(true));
    const signedOut = () => setMe(null);
    const net = () => setOnline(navigator.onLine);
    addEventListener("bv:signed-out", signedOut);
    addEventListener("online", net);
    addEventListener("offline", net);
    return () => {
      removeEventListener("bv:signed-out", signedOut);
      removeEventListener("online", net);
      removeEventListener("offline", net);
    };
  }, []);
  // New reservations and replies arrive while the app is open.
  useEffect(() => {
    if (!me || isDemo) return;
    const timer = setInterval(() => document.visibilityState === "visible" && refresh(), 45_000);
    return () => clearInterval(timer);
  }, [me?.id]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.size = String(access.size);
    for (const key of ["contrast", "simple", "still"] as const) root.toggleAttribute(`data-${key}`, access[key]);
  }, [access]);

  const [first, second, third] = route.parts;
  const query = route.query;
  const signedIn = (screen: ReactNode) => (me ? screen : <Login />);
  const staff = (screen: ReactNode) => signedIn(<HouseGate>{screen}</HouseGate>);

  const screen = (): ReactNode => {
    switch (first ?? "") {
      case "":
        return me?.role === "publisher_owner" ? (
          <HouseGate>
            <Dashboard />
          </HouseGate>
        ) : me?.role === "publisher_staff" ? (
          <HouseGate>
            <HouseOrders />
          </HouseGate>
        ) : (
          <Home spot={spot} />
        );
      case "search":
        return <SearchScreen query={query} spot={spot} />;
      case "book":
        return <BookScreen key={second} id={second} spot={spot} />;
      case "map":
        return <MapScreen key={String(query)} query={query} />;
      case "publisher":
        return <PublisherScreen id={second} />;
      case "author":
        return <AuthorScreen id={second} />;
      case "assistant":
        return <Assistant />;
      case "scan":
        return <Scan />;
      case "community":
        return <Community />;
      case "post":
        return <PostScreen id={second} />;
      case "events":
        return <Events />;
      case "login":
        return <Login />;
      case "join":
        return <Join />;
      case "signup":
        return second === "publisher" ? <SignupPublisher /> : <SignupReader next={query.get("next") ?? "/"} />;
      case "welcome":
        return signedIn(<Welcome next={query.get("next") ?? "/"} />);
      case "verify":
        return <Verify email={query.get("email") ?? ""} next={query.get("next") ?? "/"} />;
      case "forgot":
        return <Forgot />;
      case "staff":
        return <StaffJoin />;
      case "author-apply":
        return <AuthorApply />;
      case "privacy":
        return <Privacy />;
      case "accessibility":
        return <Accessibility />;
      case "settings":
        return <Settings />;
      case "wishlist":
        return signedIn(<Wishlist spot={spot} />);
      case "shared":
        return signedIn(<SharedList code={query.get("code") ?? ""} />);
      case "shelves":
        return signedIn(<Shelves />);
      case "cart":
        return signedIn(<Cart spot={spot} />);
      case "orders":
        return signedIn(<Orders />);
      case "rate":
        return signedIn(<Rate id={second} />);
      case "tickets":
        return signedIn(<Tickets />);
      case "notifications":
        return signedIn(<Notifications />);
      case "profile":
        return signedIn(<Profile />);
      case "signing":
        return signedIn(<Signing />);
      case "read":
        return signedIn(<Reader id={second} />);
      case "admin":
        return me?.role === "admin" ? <Admin section={second} /> : <Login />;
      case "house":
        switch (second ?? "") {
          case "":
            return staff(<Dashboard />);
          case "catalogue":
            return staff(<Catalogue />);
          case "book":
            return staff(<BookForm key={third} id={third} />);
          case "import":
            return staff(<Import />);
          case "orders":
            return staff(<HouseOrders />);
          case "assistant":
            return staff(<HouseAssistant />);
          case "booth":
            return staff(<BoothProfile />);
          case "team":
            return staff(<Team />);
          case "offers":
            return staff(<Offers />);
          case "event":
            return staff(<EventForm />);
        }
    }
    return (
      <main>
        <h1>{tr("الصفحة غير موجودة", "Page not found")}</h1>
        <a className="btn" href="#/">
          {tr("للرئيسية", "Home")}
        </a>
      </main>
    );
  };

  const bare =
    ["login", "join", "signup", "welcome", "verify", "forgot", "staff", "read", "admin"].includes(first) ||
    (!me && ["wishlist", "cart", "orders", "shelves"].includes(first));
  return (
    <AppContext.Provider value={{ me, setMe, toast, version, refresh }}>
      {isDemo && (
        <div className="demo">
          {tr(
            "نسخة تجريبية: الدور والكتب للتوضيح، وبياناتك تبقى على جهازك.",
            "Demo: sample publishers and books. Your data stays on this device.",
          )}
        </div>
      )}
      {!online && (
        <div className="demo" role="status">
          {tr("بدون إنترنت: نعرض آخر نسخة محفوظة.", "Offline: showing the last saved copy.")}
        </div>
      )}
      {ready ? (
        screen()
      ) : (
        <main>
          <Skeleton />
        </main>
      )}
      {ready && !bare && <Nav me={me} path={route.path} />}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {mail && (
        <button className="toast" style={{ bottom: "1rem" }} onClick={() => setMail("")}>
          {tr("بريد النسخة التجريبية (اضغط للإغلاق):", "Demo inbox (tap to close):")}
          {"\n"}
          {mail}
        </button>
      )}
    </AppContext.Provider>
  );
}
