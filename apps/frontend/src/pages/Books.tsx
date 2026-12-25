import { useState } from "react";
import { Loaded, Notice, PageTitle, money } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import { isReader, type Book, type User } from "../types";

export default function Books({ user }: { user: User | null }) {
  // The API only serves signed-in visitors.
  const books = useLoad<{ books: Book[] }>(user ? "/books" : null);
  const { busy, notice, run } = useAction();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [publisher, setPublisher] = useState("");

  if (!user)
    return (
      <>
        <PageTitle title="الكتب" />
        <p>
          <a href="#/login">سجّل الدخول</a> لتتصفح الكتب التي أضافتها دور النشر.
        </p>
      </>
    );

  const all = books.data?.books ?? [];
  const unique = (list: (string | undefined)[]) =>
    [...new Set(list.filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, "ar"));
  const needle = query.trim().toLowerCase();
  const shown = all.filter(
    (b) =>
      (!category || b.category === category) &&
      (!publisher || b.publisherId?.name === publisher) &&
      (!needle ||
        [b.title, b.authorName, b.language, b.category, b.publisherId?.name]
          .join(" ")
          .toLowerCase()
          .includes(needle)),
  );

  return (
    <>
      <PageTitle title="الكتب" />
      <div className="filters" role="search">
        <input
          type="search"
          aria-label="بحث"
          placeholder="عنوان أو كاتب أو دار"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select aria-label="التصنيف" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">كل التصنيفات</option>
          {unique(all.map((b) => b.category)).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select aria-label="دار النشر" value={publisher} onChange={(e) => setPublisher(e.target.value)}>
          <option value="">كل دور النشر</option>
          {unique(all.map((b) => b.publisherId?.name)).map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </div>
      <Notice notice={notice} />
      <Loaded
        loading={books.loading}
        error={books.error}
        retry={books.reload}
        empty={shown.length === 0}
        emptyText={all.length ? "لا يوجد كتاب يطابق بحثك." : "لم تضف أي دار نشر كتبها بعد."}
      >
        <ul className="list">
          {shown.map((b) => (
            <li key={b._id} className="book">
              {b.coverUrl?.startsWith("https://") && (
                <img src={b.coverUrl} alt="" width={64} height={92} loading="lazy" />
              )}
              <div>
                <h2>{b.title}</h2>
                <p>
                  {b.authorName}
                  {b.translatorName && `، ترجمة ${b.translatorName}`}
                </p>
                <small>
                  {[
                    b.publisherId?.name,
                    b.category,
                    b.language,
                    b.pageCount && `${b.pageCount} صفحة`,
                    b.publisherId?.boothHall &&
                      `صالة ${b.publisherId.boothHall} جناح ${b.publisherId.boothNumber || "غير محدد"}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </div>
              <b className="price">{money(b.price)}</b>
              {isReader(user) && (
                <div className="row-actions">
                  <button disabled={busy} onClick={() => void run(`/shelves/${b._id}/wishlist`)}>
                    أضف للأمنيات
                  </button>
                  <button disabled={busy} onClick={() => void run(`/cart/${b._id}`, "POST", { quantity: 1 })}>
                    أضف للسلة
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Loaded>
    </>
  );
}
