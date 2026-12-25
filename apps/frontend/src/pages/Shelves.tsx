import { useState } from "react";
import { Loaded, Notice, PageTitle } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import type { ShelfEntry, ShelfStatus } from "../types";

const shelves: [ShelfStatus, string][] = [
  ["wishlist", "الأمنيات"],
  ["owned", "المقتناة"],
  ["reading", "أقرأ الآن"],
  ["completed", "انتهيت منها"],
];

export default function Shelves() {
  const [active, setActive] = useState<ShelfStatus>("wishlist");
  const [place, setPlace] = useState("");
  const shelf = useLoad<{ entries: ShelfEntry[] }>(`/shelves${place}`);
  const { busy, notice, setNotice, run } = useAction(shelf.reload);
  const shown = shelf.data?.entries.filter((e) => e.status === active) ?? [];

  const sortByDistance = () => {
    if (!navigator.geolocation) return setNotice({ text: "المتصفح لا يدعم تحديد الموقع.", ok: false });
    navigator.geolocation.getCurrentPosition(
      (p) => setPlace(`?lat=${p.coords.latitude.toFixed(3)}&lng=${p.coords.longitude.toFixed(3)}`),
      () =>
        setNotice({
          text: "لم نحصل على موقعك. اسمح للمتصفح بالوصول إلى الموقع ثم حاول مرة أخرى.",
          ok: false,
        }),
      { timeout: 10_000 },
    );
  };

  return (
    <>
      <PageTitle title="رفوفي" />
      <div className="tabs">
        {shelves.map(([id, name]) => (
          <button key={id} aria-pressed={active === id} onClick={() => setActive(id)}>
            {name}
          </button>
        ))}
      </div>
      {active === "wishlist" && (
        <button className="link" onClick={sortByDistance}>
          رتّب حسب أقرب دار نشر لموقعي
        </button>
      )}
      <Notice notice={notice} />
      <Loaded
        loading={shelf.loading}
        error={shelf.error}
        retry={shelf.reload}
        empty={shown.length === 0}
        emptyText="هذا الرف فارغ."
      >
        <ul className="list">
          {shown.map((entry) => (
            <li key={entry._id}>
              <div>
                <h2>{entry.bookId?.title ?? "كتاب لم يعد متاحًا"}</h2>
                <small>
                  {[entry.bookId?.authorName, entry.bookId?.publisherId?.name].filter(Boolean).join(" · ")}
                </small>
              </div>
              {entry.bookId && (
                <select
                  aria-label={`رف ${entry.bookId.title}`}
                  value={entry.status}
                  disabled={busy}
                  onChange={(e) =>
                    void run(`/shelves/${entry.bookId!._id}`, "PATCH", { status: e.target.value })
                  }
                >
                  {shelves.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
            </li>
          ))}
        </ul>
      </Loaded>
    </>
  );
}
