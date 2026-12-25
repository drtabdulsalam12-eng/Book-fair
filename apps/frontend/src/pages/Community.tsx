import { useState, type FormEvent } from "react";
import { Field, Loaded, Notice, PageTitle } from "../components/ui";
import { useAction, useLoad } from "../hooks";
import type { Book, Comment, Post, User } from "../types";

const kinds: Record<string, string> = {
  post: "منشور",
  quote: "اقتباس",
  announcement: "إعلان",
  review: "مراجعة",
};
type Follows = { follows: { targetUserId?: string; publisherId?: string }[] };

export default function Community({ user }: { user: User }) {
  const posts = useLoad<{ posts: Post[] }>("/posts");
  const books = useLoad<{ books: Book[] }>("/books");
  const follows = useLoad<Follows>("/follows/mine");
  const refresh = () => {
    posts.reload();
    follows.reload();
  };
  const { busy, notice, run } = useAction(refresh);
  const [kind, setKind] = useState("post");
  const followed = new Set(follows.data?.follows.map((f) => f.targetUserId ?? f.publisherId));
  // Authors may only quote from books registered to their own account.
  const linkable = (books.data?.books ?? []).filter(
    (b) => !(user.role === "author" && kind === "quote") || b.authorId === user.id,
  );

  async function publish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    const form = new FormData(element);
    const text = (key: string) => String(form.get(key) ?? "").trim() || undefined;
    if (
      await run("/posts", "POST", {
        kind,
        title: text("title"),
        body: text("body"),
        quoteSource: text("quoteSource"),
        bookId: text("bookId"),
      })
    )
      element.reset();
  }

  return (
    <>
      <PageTitle title="المجتمع" />
      <details className="composer">
        <summary>اكتب مشاركة</summary>
        <form onSubmit={publish}>
          <label className="field">
            <span>النوع</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {Object.entries(kinds).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <Field label="العنوان (اختياري)" name="title" maxLength={120} />
          <label className="field">
            <span>النص</span>
            <textarea name="body" required maxLength={1800} rows={4} />
          </label>
          {kind === "quote" && <Field label="مصدر الاقتباس" name="quoteSource" required maxLength={180} />}
          <label className="field">
            <span>الكتاب المرتبط</span>
            <select name="bookId" required={user.role === "author" && kind === "quote"}>
              <option value="">بدون كتاب</option>
              {linkable.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.title}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" disabled={busy}>
            نشر
          </button>
        </form>
      </details>
      <Notice notice={notice} />
      <Loaded
        loading={posts.loading}
        error={posts.error}
        retry={posts.reload}
        empty={!posts.data?.posts.length}
        emptyText="لا توجد مشاركات بعد. اكتب الأولى."
      >
        {posts.data?.posts.map((post) => (
          <PostView key={post._id} post={post} user={user} busy={busy} run={run} followed={followed} />
        ))}
      </Loaded>
    </>
  );
}

function PostView({
  post,
  user,
  busy,
  run,
  followed,
}: {
  post: Post;
  user: User;
  busy: boolean;
  followed: Set<string | undefined>;
  run: (path: string, method?: string, body?: unknown) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const mine = post.authorId?._id === user.id;
  const target = post.publisherId
    ? { publisherId: post.publisherId._id }
    : post.authorId && !mine
      ? { targetUserId: post.authorId._id }
      : null;
  const following = followed.has(post.publisherId?._id ?? post.authorId?._id);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (
      await run(`/posts/${post._id}`, "PATCH", {
        title: String(form.get("title")),
        body: String(form.get("body")),
      })
    )
      setEditing(false);
  }

  return (
    <article className="post">
      <small>
        {post.publisherId?.name ?? post.authorId?.name ?? "عضو"} · {kinds[post.kind] ?? post.kind} ·{" "}
        {new Date(post.createdAt).toLocaleDateString("ar-EG")}
        {post.bookId && ` · عن «${post.bookId.title}»`}
      </small>
      {editing ? (
        <form onSubmit={save}>
          <Field label="العنوان" name="title" defaultValue={post.title} maxLength={120} />
          <label className="field">
            <span>النص</span>
            <textarea name="body" defaultValue={post.body} required maxLength={1800} rows={4} />
          </label>
          <div className="row-actions">
            <button disabled={busy}>حفظ</button>
            <button type="button" onClick={() => setEditing(false)}>
              إلغاء
            </button>
          </div>
        </form>
      ) : (
        <>
          {post.title && <h2>{post.title}</h2>}
          <p className={post.kind === "quote" ? "body quote" : "body"}>{post.body}</p>
          {post.quoteSource && <small>{post.quoteSource}</small>}
        </>
      )}
      <div className="row-actions">
        <button
          aria-pressed={post.likedByMe}
          disabled={busy}
          onClick={() => void run(`/posts/${post._id}/like`)}
        >
          أعجبني ({post.likeCount})
        </button>
        <button
          aria-pressed={post.savedByMe}
          disabled={busy}
          onClick={() => void run(`/posts/${post._id}/save`)}
        >
          {post.savedByMe ? "محفوظ" : "حفظ"}
        </button>
        {target && (
          <button disabled={busy} onClick={() => void run("/follows", following ? "DELETE" : "POST", target)}>
            {following ? "إلغاء المتابعة" : "متابعة"}
          </button>
        )}
        <button aria-expanded={open} onClick={() => setOpen(!open)}>
          التعليقات
        </button>
        {mine && <button onClick={() => setEditing(true)}>تعديل</button>}
        {(mine || user.role === "owner") && (
          <button
            disabled={busy}
            onClick={() =>
              window.confirm("حذف المشاركة وتعليقاتها؟") && void run(`/posts/${post._id}`, "DELETE")
            }
          >
            حذف
          </button>
        )}
      </div>
      {open && <Comments postId={post._id} user={user} />}
    </article>
  );
}

function Comments({ postId, user }: { postId: string; user: User }) {
  const list = useLoad<{ comments: Comment[] }>(`/posts/${postId}/comments`);
  const { busy, notice, run } = useAction(list.reload);
  const [replyTo, setReplyTo] = useState("");
  const [editing, setEditing] = useState("");
  const all = list.data?.comments ?? [];

  const send = async (e: FormEvent<HTMLFormElement>, path: string, method: string, parentId?: string) => {
    e.preventDefault();
    const element = e.currentTarget;
    const body = String(new FormData(element).get("body")).trim();
    if (body && (await run(path, method, { body, parentId }))) {
      element.reset();
      setReplyTo("");
      setEditing("");
    }
  };

  const view = (c: Comment, nested = false) => (
    <div key={c._id} className={nested ? "comment nested" : "comment"}>
      {editing === c._id ? (
        <form
          className="inline-form"
          onSubmit={(e) => void send(e, `/posts/${postId}/comments/${c._id}`, "PATCH")}
        >
          <input name="body" aria-label="تعديل التعليق" defaultValue={c.body} required maxLength={700} />
          <button disabled={busy}>حفظ</button>
        </form>
      ) : (
        <p>
          <b>{c.authorId?.name ?? "عضو"}:</b> {c.body}
        </p>
      )}
      <div className="row-actions">
        {!nested && <button onClick={() => setReplyTo(replyTo === c._id ? "" : c._id)}>رد</button>}
        {c.authorId?._id === user.id && (
          <>
            <button onClick={() => setEditing(editing === c._id ? "" : c._id)}>تعديل</button>
            <button
              disabled={busy}
              onClick={() =>
                window.confirm("حذف التعليق والردود عليه؟") &&
                void run(`/posts/${postId}/comments/${c._id}`, "DELETE")
              }
            >
              حذف
            </button>
          </>
        )}
      </div>
      {all.filter((r) => r.parentId === c._id).map((r) => view(r, true))}
      {replyTo === c._id && (
        <form
          className="inline-form"
          onSubmit={(e) => void send(e, `/posts/${postId}/comments`, "POST", c._id)}
        >
          <input name="body" aria-label="الرد" placeholder="ردك" required maxLength={700} />
          <button disabled={busy}>إرسال</button>
        </form>
      )}
    </div>
  );

  return (
    <div className="comments">
      <Loaded loading={list.loading} error={list.error} retry={list.reload}>
        {all.filter((c) => !c.parentId).map((c) => view(c))}
      </Loaded>
      <Notice notice={notice} />
      <form className="inline-form" onSubmit={(e) => void send(e, `/posts/${postId}/comments`, "POST")}>
        <input name="body" aria-label="تعليق جديد" placeholder="تعليقك" required maxLength={700} />
        <button disabled={busy}>إرسال</button>
      </form>
    </div>
  );
}
