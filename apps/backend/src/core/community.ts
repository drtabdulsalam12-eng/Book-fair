import { z } from "zod";
import { fail, forbidden, house, input, me, notFound, optional, route, text, type Ctx } from "./http.js";
import { authorName, searchBooks } from "./catalog.js";
import { notify } from "./shared.js";
import type { Comment, Post, Publisher, User } from "./types.js";
import { normalize, randomHex } from "./util.js";

async function byline(c: Ctx, userId: string, publisherId: string) {
  if (publisherId) {
    const p = await c.store.get<Publisher>("publishers", publisherId);
    return { id: publisherId, name: p?.name ?? "", kind: "publisher", avatar: p?.logo };
  }
  const user = await c.store.get<User>("users", userId);
  return { id: userId, name: user ? user.penName || user.name : "", kind: user?.isAuthor ? "author" : "reader", avatar: user?.avatar };
}

async function postView(c: Ctx, post: Post) {
  const likes = await c.store.find<{ id: string; userId: string }>("likes", { postId: post.id });
  const saves = await c.store.find<{ id: string; userId: string }>("saves", { postId: post.id });
  const comments = await c.store.find<Comment>("comments", { postId: post.id, hidden: false });
  const book = post.bookId ? await c.store.get<{ id: string; title: string; author: string; category: string }>("books", post.bookId) : null;
  return {
    ...post,
    author: await byline(c, post.userId, post.publisherId),
    book: book && { id: book.id, title: book.title, author: book.author, category: book.category },
    likes: likes.length,
    comments: comments.length,
    liked: likes.some((l) => l.userId === c.user?.id),
    saved: saves.some((s) => s.userId === c.user?.id),
    mine: post.userId === c.user?.id,
  };
}

async function visiblePost(c: Ctx, id: string) {
  const post = await c.store.get<Post>("posts", id);
  return post && !post.hidden ? post : notFound();
}

route("GET", "/posts", "public", async (c) => {
  const posts = await c.store.find<Post>("posts", { hidden: false });
  const writers = new Set(
    (await c.store.find<User>("users")).filter((u) => u.isAuthor || u.role === "admin").map((u) => u.id),
  );
  return Promise.all(
    posts
      .filter((p) => p.publisherId || writers.has(p.userId))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 60)
      .map((p) => postView(c, p)),
  );
});
route("GET", "/posts/saved", "user", async (c) => {
  const saved = await c.store.find<{ id: string; postId: string }>("saves", { userId: me(c).id });
  const result = [];
  for (const s of saved) {
    const post = await c.store.get<Post>("posts", s.postId);
    if (post && !post.hidden) result.push(await postView(c, post));
  }
  return result;
});
route("GET", "/posts/:id", "public", async (c) => {
  const post = await visiblePost(c, c.params.id);
  const comments = await c.store.find<Comment>("comments", { postId: post.id, hidden: false });
  return {
    ...(await postView(c, post)),
    replies: await Promise.all(
      comments
        .sort((a, b) => a.createdAt - b.createdAt)
        .map(async (m) => ({ ...m, author: await byline(c, m.userId, ""), mine: m.userId === c.user?.id })),
    ),
  };
});

route("POST", "/posts", "user", async (c) => {
  const user = me(c);
  const data = input(
    c,
    z.object({ text: text(2000), quote: optional(600), bookId: optional(40), asPublisher: z.boolean().default(false) }),
  );
  if (!data.asPublisher && !user.isAuthor && user.role !== "admin")
    fail(403, "النشر للكتّاب ودور النشر بس.", "Only authors and publishers can post.");
  const publisherId = data.asPublisher ? (await house(c, "posts")).id : "";
  if (data.bookId && !(await searchBooks(c, {})).some((b) => b.id === data.bookId)) notFound();
  if (data.quote && !data.bookId) fail(400, "اختار الكتاب اللي منه الاقتباس.", "Choose the book you are quoting.");
  const post: Post = {
    id: randomHex(12),
    userId: user.id,
    publisherId,
    text: data.text,
    quote: data.quote,
    bookId: data.bookId,
    createdAt: c.now(),
    hidden: false,
  };
  await c.store.insert("posts", post);
  const source = publisherId || user.id;
  const followers = await c.store.find<{ id: string; userId: string }>("follows", { targetId: source });
  const name = (await byline(c, user.id, publisherId)).name;
  await notify(
    c,
    followers.map((f) => f.userId),
    "community",
    `منشور جديد من ${name}.`,
    `New post from ${name}.`,
    `/post/${post.id}`,
  );
  return postView(c, post);
});
route("DELETE", "/posts/:id", "user", async (c) => {
  const post = await visiblePost(c, c.params.id);
  if (post.userId !== me(c).id && me(c).role !== "admin") forbidden();
  await c.store.update("posts", post.id, { hidden: true });
  return {};
});

for (const [kind, collection] of [
  ["like", "likes"],
  ["save", "saves"],
] as const) {
  route("PUT", `/posts/:id/${kind}`, "user", async (c) => {
    const user = me(c);
    const post = await visiblePost(c, c.params.id);
    const id = `${user.id}:${post.id}`;
    if (!(await c.store.insert(collection, { id, userId: user.id, postId: post.id })))
      await c.store.remove(collection, id);
    return postView(c, post);
  });
}

/** Only the writer may change or remove a comment. */
async function ownComment(c: Ctx) {
  const comment = await c.store.get<Comment>("comments", c.params.id);
  if (!comment || comment.hidden) return notFound();
  if (comment.userId !== me(c).id) forbidden();
  return comment;
}

route("PATCH", "/comments/:id", "user", async (c) => {
  const comment = await ownComment(c);
  await c.store.update("comments", comment.id, input(c, z.object({ text: text(2000) })));
  return {};
});

route("DELETE", "/comments/:id", "user", async (c) => {
  const comment = await ownComment(c);
  await c.store.update("comments", comment.id, { hidden: true });
  // Replies go with it, so the count matches what is shown.
  for (const reply of await c.store.find<Comment>("comments", { parentId: comment.id }))
    await c.store.update("comments", reply.id, { hidden: true });
  return {};
});

route("POST", "/posts/:id/comments", "user", async (c) => {
  const user = me(c);
  const post = await visiblePost(c, c.params.id);
  const data = input(c, z.object({ text: text(800), parentId: optional(40) }));
  const parent = data.parentId ? await c.store.get<Comment>("comments", data.parentId) : null;
  if (data.parentId && parent?.postId !== post.id) notFound();
  await c.store.insert<Comment>("comments", {
    id: randomHex(12),
    postId: post.id,
    userId: user.id,
    parentId: parent ? parent.parentId || parent.id : "",
    text: data.text,
    createdAt: c.now(),
    hidden: false,
  });
  const targets = [post.userId, parent?.userId ?? ""].filter((id) => id && id !== user.id);
  await notify(
    c,
    targets,
    "community",
    `${user.penName || user.name} رد عليك.`,
    `${user.penName || user.name} replied to you.`,
    `/post/${post.id}`,
  );
  return {};
});

route("POST", "/reports", "user", async (c) => {
  const user = me(c);
  const data = input(c, z.object({ type: z.enum(["post", "comment"]), targetId: text(40), reason: text(300) }));
  const target = await c.store.get<{ id: string; text: string }>(`${data.type}s`, data.targetId);
  if (!target) return notFound();
  await c.store.insert("reports", {
    id: `${user.id}:${target.id}`,
    userId: user.id,
    excerpt: target.text.slice(0, 200),
    done: false,
    ...data,
  });
  return {};
});

// Follow readers, authors and publishers.
route("PUT", "/follow/:id", "user", async (c) => {
  const user = me(c);
  if (c.params.id === user.id) fail(400, "ده حسابك.", "That is your own account.");
  const target = (await c.store.get("users", c.params.id)) ?? (await c.store.get("publishers", c.params.id));
  if (!target) return notFound();
  const id = `${user.id}:${c.params.id}`;
  const added = await c.store.insert("follows", { id, userId: user.id, targetId: c.params.id });
  if (!added) await c.store.remove("follows", id);
  return { following: added };
});

route("GET", "/authors", "public", async (c) => {
  const authors = await c.store.find<User>("users", { isAuthor: true });
  const follows = c.user ? await c.store.find<{ id: string; targetId: string }>("follows", { userId: c.user.id }) : [];
  return authors.map((a) => ({
    id: a.id,
    name: a.penName || a.name,
    bio: a.bio,
    following: follows.some((f) => f.targetId === a.id),
  }));
});
route("GET", "/authors/:id", "public", async (c) => {
  const user = await c.store.get<User>("users", c.params.id);
  if (!user?.isAuthor) return notFound();
  const followers = await c.store.find<{ id: string; userId: string }>("follows", { targetId: user.id });
  const name = user.penName || user.name;
  const signings = await c.store.find<{ id: string; date: string }>("signings", { authorId: user.id });
  return {
    id: user.id,
    name,
    bio: user.bio,
    followers: followers.length,
    following: followers.some((f) => f.userId === c.user?.id),
    signings,
    books: (await searchBooks(c, {})).filter((b) => normalize(b.author) === normalize(name)),
  };
});

/** Readers apply to become authors; an administrator reviews the works listed. */
route("POST", "/author-application", "user", async (c) => {
  const user = me(c);
  if (user.role !== "reader" || user.isAuthor) fail(409, "غير متاح لهذا الحساب.", "Not available for this account.");
  const data = input(c, z.object({ penName: text(80, 2), bio: text(400), works: text(600), link: optional(300) }));
  if (data.link && !/^https?:\/\//.test(data.link))
    fail(400, "الرابط لازم يبدأ بـ https.", "The link must start with https.");
  await c.store.remove("applications", user.id);
  await c.store.insert("applications", { id: user.id, email: user.email, status: "approved", reason: "", ...data });
  await c.store.update("users", user.id, { isAuthor: true, penName: data.penName, bio: data.bio });
  return {};
});
route("GET", "/author-application", "user", async (c) => c.store.get("applications", me(c).id));

route("POST", "/signings", "user", async (c) => {
  const user = me(c);
  if (!user.isAuthor) forbidden();
  const data = input(c, z.object({ date: text(10), time: text(5), hall: text(4), code: text(8) }));
  await c.store.insert("signings", { id: randomHex(12), authorId: user.id, ...data });
  const followers = await c.store.find<{ id: string; userId: string }>("follows", { targetId: user.id });
  const name = await authorName(c, user.id);
  await notify(
    c,
    followers.map((f) => f.userId),
    "events",
    `توقيع ${name}: ${data.date} ${data.time}، صالة ${data.hall} جناح ${data.code}.`,
    `${name} signing: ${data.date} ${data.time}, hall ${data.hall}, booth ${data.code}.`,
    `/author/${user.id}`,
  );
  return {};
});

// Reading circles
type Circle = { id: string; name: string; about: string };
route("GET", "/circles", "public", async (c) => {
  const circles = await c.store.find<Circle>("circles");
  return Promise.all(
    circles.map(async (x) => {
      const members = await c.store.find<{ id: string; userId: string }>("memberships", { circleId: x.id });
      return { ...x, members: members.length, joined: members.some((m) => m.userId === c.user?.id) };
    }),
  );
});
route("POST", "/circles", "user", async (c) => {
  const user = me(c);
  const data = input(c, z.object({ name: text(80, 3), about: text(300) }));
  const id = randomHex(12);
  await c.store.insert("circles", { id, ...data });
  await c.store.insert("memberships", { id: `${user.id}:${id}`, userId: user.id, circleId: id });
  return {};
});
route("PUT", "/circles/:id", "user", async (c) => {
  const user = me(c);
  if (!(await c.store.get("circles", c.params.id))) notFound();
  const id = `${user.id}:${c.params.id}`;
  if (!(await c.store.insert("memberships", { id, userId: user.id, circleId: c.params.id })))
    await c.store.remove("memberships", id);
  return {};
});
