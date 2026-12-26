import { useState } from "react";
import { api } from "../lib/api";
import { go, useAction, useApp, useData, type BookView } from "../lib/app";
import { booth, hallName, num, tr, when } from "../lib/i18n";
import { Icon } from "../ui/icons";
import { Area, Back, BookRow, Empty, Field, Select, Sheet, Skeleton, Tabs, Title } from "../ui/kit";

const kindName = (k: string) =>
  k === "author" ? tr("كاتب", "Author") : k === "publisher" ? tr("دار نشر", "Publisher") : tr("قارئ", "Reader");
const profile = (a: { id: string; kind: string }) =>
  a.kind === "publisher" ? `#/publisher/${a.id}` : a.kind === "author" ? `#/author/${a.id}` : undefined;

export function PostCard({ post }: { post: any }) {
  const { me, toast } = useApp();
  const { run } = useAction();
  const [report, setReport] = useState(false);
  const act = (path: string) => (me ? run(() => api("PUT", path)) : go("/login"));
  const share = () =>
    navigator.clipboard.writeText(`${location.href.split("#")[0]}#/post/${post.id}`).then(
      () => toast(tr("اتنسخ رابط المنشور.", "Link copied.")),
      () => toast(tr("تعذر النسخ.", "Could not copy.")),
    );
  return (
    <article className="post">
      <header>
        <span className="avatar" aria-hidden="true">
          {post.author.name.slice(0, 1)}
        </span>
        <a href={profile(post.author)}>{post.author.name}</a>
        <small>
          {kindName(post.author.kind)}، {when(post.createdAt)}
        </small>
      </header>
      <p>{post.text}</p>
      {post.quote && <blockquote>{post.quote}</blockquote>}
      {post.book && (
        <p>
          <a href={`#/book/${post.book.id}`}>«{post.book.title}»</a>
        </p>
      )}
      <footer>
        <button aria-pressed={post.liked} onClick={() => act(`/posts/${post.id}/like`)}>
          {tr("إعجاب", "Like")} {num(post.likes)}
        </button>
        <a href={`#/post/${post.id}`}>
          {tr("ردود", "Replies")} {num(post.comments)}
        </a>
        <button aria-pressed={post.saved} onClick={() => act(`/posts/${post.id}/save`)}>
          {post.saved ? tr("محفوظ", "Saved") : tr("حفظ", "Save")}
        </button>
        <button onClick={share}>{tr("نسخ الرابط", "Copy link")}</button>
        {me && !post.mine && <button onClick={() => setReport(true)}>{tr("إبلاغ", "Report")}</button>}
        {post.mine && (
          <button onClick={() => run(() => api("DELETE", `/posts/${post.id}`), tr("اتحذف.", "Deleted."))}>
            {tr("حذف", "Delete")}
          </button>
        )}
      </footer>
      {report && <Report type="post" id={post.id} onClose={() => setReport(false)} />}
    </article>
  );
}

function Report({ type, id, onClose }: { type: string; id: string; onClose(): void }) {
  const [reason, setReason] = useState("");
  const { busy, run } = useAction();
  return (
    <Sheet title={tr("إبلاغ عن إساءة", "Report abuse")} onClose={onClose}>
      <Area label={tr("السبب", "Reason")} value={reason} onChange={setReason} max={300} />
      <button
        className="btn"
        disabled={busy || !reason.trim()}
        onClick={() =>
          run(
            async () => {
              await api("POST", "/reports", { type, targetId: id, reason });
              onClose();
            },
            tr("وصل البلاغ للإدارة.", "Report sent."),
          )
        }
      >
        {tr("إرسال", "Send")}
      </button>
    </Sheet>
  );
}

export function Community() {
  const { me } = useApp();
  const [tab, setTab] = useState("posts");
  const posts = useData<any[]>("/posts");
  const circles = useData<any[]>(tab === "circles" ? "/circles" : null);
  const authors = useData<any[]>(tab === "authors" ? "/authors" : null);
  const houses = useData<any[]>(tab === "houses" ? "/publishers" : null);
  const [find, setFind] = useState("");
  const [writing, setWriting] = useState(false);
  const [circle, setCircle] = useState({ name: "", about: "" });
  const { busy, run } = useAction();
  return (
    <main>
      <Title>{tr("المجتمع", "Community")}</Title>
      <Tabs
        tabs={[
          ["posts", tr("المنشورات", "Posts")],
          ["houses", tr("دور النشر", "Publishers")],
          ["circles", tr("الحلقات", "Circles")],
          ["authors", tr("المؤلفون", "Authors")],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "posts" &&
        (!posts.data ? (
          <Skeleton />
        ) : posts.data.length ? (
          posts.data.map((p) => <PostCard key={p.id} post={p} />)
        ) : (
          <Empty title={tr("لسه مفيش منشورات", "No posts yet")} />
        ))}
      {tab === "houses" && (
        <>
          <Field label={tr("دوّر على دار نشر", "Find a publisher")} type="search" value={find} onChange={setFind} />
          {!houses.data ? (
            <Skeleton />
          ) : (
            houses.data
              .filter((h) => `${h.name} ${h.nameEn}`.toLowerCase().includes(find.trim().toLowerCase()))
              .map((h) => (
                <a key={h.id} className="line" href={`#/publisher/${h.id}`}>
                  <span>
                    <h3>{h.name}</h3>
                    <small>{h.about}</small>
                  </span>
                </a>
              ))
          )}
        </>
      )}
      {tab === "circles" && (
        <>
          {circles.data?.map((c) => (
            <div className="box flex" key={c.id}>
              <div className="grow">
                <h3>{c.name}</h3>
                <small>
                  {c.about}، {num(c.members)} {tr("أعضاء", "members")}
                </small>
              </div>
              <button
                className="btn small"
                disabled={busy}
                onClick={() => (me ? run(() => api("PUT", `/circles/${c.id}`)) : go("/login"))}
              >
                {c.joined ? tr("خروج", "Leave") : tr("انضم", "Join")}
              </button>
            </div>
          ))}
          {me && (
            <details>
              <summary>{tr("حلقة جديدة", "New circle")}</summary>
              <Field
                label={tr("اسم الحلقة", "Name")}
                value={circle.name}
                onChange={(name) => setCircle({ ...circle, name })}
              />
              <Field
                label={tr("عن إيه؟", "About")}
                value={circle.about}
                onChange={(about) => setCircle({ ...circle, about })}
              />
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api("POST", "/circles", circle);
                    setCircle({ name: "", about: "" });
                  })
                }
              >
                {tr("إنشاء", "Create")}
              </button>
            </details>
          )}
        </>
      )}
      {tab === "authors" &&
        (authors.data?.length ? (
          authors.data.map((a) => (
            <a key={a.id} className="line" href={`#/author/${a.id}`}>
              <span>
                <h3>{a.name}</h3>
                <small>{a.bio}</small>
              </span>
              <small>{a.following ? tr("متابَع", "Following") : ""}</small>
            </a>
          ))
        ) : (
          <p className="muted">{tr("مفيش مؤلفين مسجلين لسه.", "No authors yet.")}</p>
        ))}
      {(me?.isAuthor || (me && ["publisher_owner", "publisher_staff"].includes(me.role) && (me.role === "publisher_owner" || me.permissions.includes("posts" as never)))) && (
      <button
        className="fab"
        aria-label={tr("منشور جديد", "New post")}
        onClick={() => (me ? setWriting(true) : go("/login"))}
      >
        <Icon name="plus" />
      </button>
      )}
      {writing && <Compose onClose={() => setWriting(false)} />}
    </main>
  );
}

function Compose({ onClose }: { onClose(): void }) {
  const { me } = useApp();
  const house = me!.role === "publisher_owner" || me!.permissions.includes("posts");
  const { data: books } = useData<BookView[]>("/books");
  const [form, setForm] = useState({ text: "", quote: "", bookId: "" });
  const { busy, run } = useAction();
  return (
    <Sheet
      title={house ? tr("منشور باسم الدار", "Post as the publisher") : tr("منشور جديد", "New post")}
      onClose={onClose}
    >
      <Area label={tr("اكتب", "Write")} value={form.text} onChange={(text) => setForm({ ...form, text })} max={2000} />
      <Select
        label={tr("عن كتاب (اختياري)", "About a book (optional)")}
        value={form.bookId}
        onChange={(bookId) => setForm({ ...form, bookId })}
        empty={tr("بدون", "None")}
        options={(books ?? []).map((b) => [b.id, `${b.title}، ${b.author}`])}
      />
      {form.bookId && (
        <Area
          label={tr("اقتباس من الكتاب (اختياري)", "Quote (optional)")}
          value={form.quote}
          onChange={(quote) => setForm({ ...form, quote })}
          max={600}
        />
      )}
      <button
        className="btn"
        disabled={busy || !form.text.trim()}
        onClick={() =>
          run(
            async () => {
              await api("POST", "/posts", { ...form, quote: form.bookId ? form.quote : "", asPublisher: house });
              onClose();
            },
            tr("اتنشر.", "Posted."),
          )
        }
      >
        {tr("نشر", "Publish")}
      </button>
    </Sheet>
  );
}

export function PostScreen({ id }: { id: string }) {
  const { me } = useApp();
  const { data: post, error } = useData(`/posts/${id}`);
  const [text, setText] = useState("");
  const [parent, setParent] = useState<any>(null);
  const [report, setReport] = useState("");
  const { busy, run } = useAction();
  return (
    <main>
      <Back />
      {error ? (
        <p role="alert">{error}</p>
      ) : !post ? (
        <Skeleton />
      ) : (
        <>
          <PostCard post={post} />
          {post.replies
            .filter((r: any) => !r.parentId)
            .flatMap((r: any) => [r, ...post.replies.filter((x: any) => x.parentId === r.id)])
            .map((r: any) => (
              <div key={r.id} className={`post ${r.parentId ? "reply" : ""}`}>
                <header>
                  <b>{r.author.name}</b>
                  <small>{when(r.createdAt)}</small>
                </header>
                <p>{r.text}</p>
                {me && (
                  <footer>
                    <button onClick={() => setParent(r)}>{tr("رد", "Reply")}</button>
                    {!r.mine && <button onClick={() => setReport(r.id)}>{tr("إبلاغ", "Report")}</button>}
                  </footer>
                )}
              </div>
            ))}
          {me ? (
            <>
              {parent && (
                <p>
                  <small>
                    {tr("بترد على", "Replying to")} {parent.author.name}{" "}
                    <button className="link" onClick={() => setParent(null)}>
                      {tr("إلغاء", "Cancel")}
                    </button>
                  </small>
                </p>
              )}
              <Area label={tr("ردك", "Your reply")} value={text} onChange={setText} max={800} />
              <button
                className="btn"
                disabled={busy || !text.trim()}
                onClick={() =>
                  run(async () => {
                    await api("POST", `/posts/${id}/comments`, { text, parentId: parent?.id ?? "" });
                    setText("");
                    setParent(null);
                  })
                }
              >
                {tr("إرسال الرد", "Reply")}
              </button>
            </>
          ) : (
            <a className="btn" href="#/login">
              {tr("سجّل الدخول للرد", "Sign in to reply")}
            </a>
          )}
          {report && <Report type="comment" id={report} onClose={() => setReport("")} />}
        </>
      )}
    </main>
  );
}

export function AuthorScreen({ id }: { id: string }) {
  const { me } = useApp();
  const { data: a, error } = useData(`/authors/${id}`);
  const { busy, run } = useAction();
  return (
    <main>
      <Back />
      {error ? (
        <p role="alert">{error}</p>
      ) : !a ? (
        <Skeleton />
      ) : (
        <>
          <Title note={tr(`كاتب موثّق، ${num(a.followers)} متابع`, `Verified author, ${a.followers} followers`)}>
            {a.name}
          </Title>
          <p>{a.bio}</p>
          {me?.id !== a.id && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => (me ? run(() => api("PUT", `/follow/${a.id}`)) : go("/login"))}
            >
              {a.following ? tr("متابَع", "Following") : tr("متابعة", "Follow")}
            </button>
          )}
          {a.signings.map((s: any) => (
            <a key={s.id} className="box" href={`#/map?hall=${s.hall}&to=${s.code}`}>
              <small>{tr("حفل توقيع", "Signing")}</small>
              <br />
              <b>
                {s.date} {s.time}، {booth(s.hall, s.code)}
              </b>
            </a>
          ))}
          <h2>{tr("أعماله في المعرض", "Books at the fair")}</h2>
          {a.books.length ? (
            a.books.map((b: BookView) => <BookRow key={b.id} book={b} />)
          ) : (
            <p className="muted">{tr("مفيش أعمال مسجلة باسمه في المعرض.", "No listed works yet.")}</p>
          )}
        </>
      )}
    </main>
  );
}

export function Signing() {
  const [form, setForm] = useState({ date: "2027-01-23", time: "17:00", hall: "1", code: "A01" });
  const set = (k: keyof typeof form) => (v: string) => setForm({ ...form, [k]: v });
  const { busy, run } = useAction();
  return (
    <main>
      <Back />
      <Title note={tr("متابعينك هيوصلهم إشعار.", "Your followers are notified.")}>{tr("حفل توقيع", "Signing")}</Title>
      <div className="pair">
        <Field
          label={tr("اليوم", "Day")}
          type="date"
          min="2027-01-20"
          max="2027-02-02"
          value={form.date}
          onChange={set("date")}
        />
        <Field label={tr("الساعة", "Time")} type="time" value={form.time} onChange={set("time")} />
      </div>
      <div className="pair">
        <Select
          label={tr("الصالة", "Hall")}
          value={form.hall}
          onChange={set("hall")}
          options={["1", "2", "3"].map((h) => [h, hallName(h)])}
        />
        <Field
          label={tr("الجناح", "Booth")}
          value={form.code}
          onChange={(v) => set("code")(v.toUpperCase())}
          dir="ltr"
        />
      </div>
      <button
        className="btn"
        disabled={busy}
        onClick={() =>
          run(
            async () => {
              await api("POST", "/signings", form);
              go("/settings");
            },
            tr("اتعلن.", "Announced."),
          )
        }
      >
        {tr("إعلان", "Announce")}
      </button>
    </main>
  );
}

export function Events() {
  const { data } = useData<any[]>("/events");
  return (
    <main>
      <Back />
      <Title
        note={tr(
          "فعاليات تضيفها دور النشر بعد مراجعتها. ليست البرنامج الرسمي للمعرض.",
          "Added by publishers after review. Not the official programme.",
        )}
      >
        {tr("الفعاليات", "Events")}
      </Title>
      {!data ? (
        <Skeleton />
      ) : data.length ? (
        data.map((e) => (
          <article className="post" key={e.id}>
            <h3>{e.title}</h3>
            <p>{e.speaker}</p>
            <small>
              {e.date}، {e.time}، {hallName(e.hall)}، {e.publisher}
            </small>
            {e.about && <p>{e.about}</p>}
          </article>
        ))
      ) : (
        <Empty title={tr("لسه مفيش فعاليات", "No events yet")} />
      )}
    </main>
  );
}
