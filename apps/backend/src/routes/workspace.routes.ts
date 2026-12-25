import mongoose from "mongoose";
import { Router } from "express";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireAuth, type AuthRequest } from "../middleware/requireAuth.js";
import { User } from "../models/User.js";
import {
  Publisher,
  EmployeeInvite,
  Book,
  Post,
  Comment,
  Follow,
  Order,
  ShelfEntry,
} from "../models/Workspace.js";
import { sendWorkspaceEmail } from "../services/workspaceEmail.service.js";
import { issueEmailVerification } from "../services/emailVerification.service.js";
import { env } from "../config/env.js";
import express from "express";
import rateLimit from "express-rate-limit";
import { readSheet } from "read-excel-file/node";
import { appLink } from "../services/email.service.js";
import { Notification, CartEntry } from "../models/Workspace.js";
export const workspaceRouter = Router();
workspaceRouter.use((req, res, next) => {
  if (req.method === "POST" && req.path === "/publishers/employees/accept") return next();
  return requireAuth(req as AuthRequest, res, next);
});
const inviteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});
const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: (req) => req.method === "GET",
  message: { error: { code: "RATE_LIMITED", message: "طلبات كثيرة. انتظر قليلًا ثم حاول مرة أخرى." } },
});
workspaceRouter.use(writeLimiter);
// z.url() alone also accepts javascript: links.
const webUrl = z.url().refine((v) => /^https?:\/\//i.test(v));
for (const name of ["id", "bookId", "commentId"])
  workspaceRouter.param(name, (_req, res, next, value) =>
    /^[a-f\d]{24}$/i.test(value)
      ? next()
      : res.status(400).json({ error: { code: "INVALID_ID", message: "المعرّف غير صالح." } }),
  );
const bad = (res: any, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message } });
const validId = (s: string) => /^[a-f\d]{24}$/i.test(s);
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 70) +
  "-" +
  crypto.randomBytes(3).toString("hex");
async function getPublisher(req: AuthRequest) {
  if (req.auth!.role === "publisher_owner")
    return Publisher.findOne({ ownerId: req.auth!.userId, status: "approved" });
  const u = await User.findById(req.auth!.userId).select("publisherId");
  return u?.get("publisherId") ? Publisher.findOne({ _id: u.get("publisherId"), status: "approved" }) : null;
}
async function allowed(req: AuthRequest, pid: string, permission: string) {
  if (req.auth!.role === "owner") return true;
  const p = await getPublisher(req);
  if (!p || String(p._id) !== pid) return false;
  if (req.auth!.role === "publisher_owner") return true;
  const u = await User.findById(req.auth!.userId).select("publisherPermissions");
  return (u?.get("publisherPermissions") || []).includes(permission);
}
workspaceRouter.post("/publishers/apply", async (req: AuthRequest, res, next) => {
  try {
    const s = z
      .object({
        name: z.string().trim().min(2).max(120),
        description: z.string().max(1200).optional(),
        contactEmail: z.string().email(),
        website: webUrl.optional(),
        documents: z.array(webUrl).max(5).default([]),
      })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "راجع بيانات دار النشر.");
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "لا يمكن لهذا الحساب تقديم طلب دار نشر.");
    await Publisher.deleteOne({ ownerId: req.auth!.userId, status: "rejected" });
    if (await Publisher.exists({ ownerId: req.auth!.userId }))
      return bad(res, 409, "APPLICATION_EXISTS", "لديك طلب دار نشر بالفعل.");
    const p = await Publisher.create({
      ...s.data,
      ownerId: req.auth!.userId,
      slug: slug(s.data.name),
      status: "pending",
    });
    res.status(201).json({ data: { publisher: p }, message: "تم إرسال طلب الاعتماد." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/publishers/current", async (req: AuthRequest, res, next) => {
  try {
    const p = await getPublisher(req);
    const u = await User.findById(req.auth!.userId).select("publisherPermissions");
    res.json({ data: { publisher: p, permissions: u?.get("publisherPermissions") || [] } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/publishers/mine", async (req: AuthRequest, res, next) => {
  try {
    const p = await Publisher.findOne({ ownerId: req.auth!.userId });
    if (!p) return res.json({ data: { publisher: null, employees: [] } });
    const employees = await User.find({ publisherId: p._id }).select(
      "name email publisherPermissions isActive",
    );
    res.json({ data: { publisher: p, employees } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.patch("/publishers/mine", async (req: AuthRequest, res, next) => {
  try {
    const p = await Publisher.findOne({ ownerId: req.auth!.userId, status: "approved" });
    if (!p) return bad(res, 403, "NOT_APPROVED", "دار النشر غير معتمدة.");
    const s = z
      .object({
        name: z.string().trim().min(2).max(120).optional(),
        description: z.string().max(1200).optional(),
        contactEmail: z.string().email().optional(),
        website: webUrl.or(z.literal("")).optional(),
        address: z.string().max(240).optional(),
        latitude: z.number().min(-90).max(90).nullable().optional(),
        longitude: z.number().min(-180).max(180).nullable().optional(),
        boothHall: z.string().max(30).optional(),
        boothNumber: z.string().max(30).optional(),
      })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "راجع البيانات.");
    Object.assign(p, s.data);
    await p.save();
    res.json({ data: { publisher: p } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/owner/publishers/pending", async (req: AuthRequest, res, next) => {
  try {
    if (req.auth!.role !== "owner") return bad(res, 403, "FORBIDDEN", "هذه العملية لمالك المنصة.");
    res.json({ data: { publishers: await Publisher.find({ status: "pending" }).sort({ createdAt: 1 }) } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.patch("/owner/publishers/:id/review", async (req: AuthRequest, res, next) => {
  try {
    if (req.auth!.role !== "owner") return bad(res, 403, "FORBIDDEN", "هذه العملية لمالك المنصة.");
    const s = z
      .object({ decision: z.enum(["approved", "rejected"]), reason: z.string().max(500).optional() })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "قرار المراجعة غير صالح.");
    const p = await Publisher.findOneAndUpdate(
      { _id: req.params.id, status: "pending" },
      { $set: { status: s.data.decision, rejectionReason: s.data.reason || "" } },
      { returnDocument: "after" },
    );
    if (!p) return bad(res, 404, "NOT_FOUND", "الطلب غير موجود.");
    if (s.data.decision === "approved")
      await User.findByIdAndUpdate(p.ownerId, {
        $set: { role: "publisher_owner" },
        $inc: { tokenVersion: 1 },
      });
    res.json({ data: { publisher: p } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/publishers/employees/invite", async (req: AuthRequest, res, next) => {
  try {
    const p = await Publisher.findOne({ ownerId: req.auth!.userId, status: "approved" });
    if (!p) return bad(res, 403, "FORBIDDEN", "إدارة الموظفين لمالك دار نشر معتمدة فقط.");
    const s = z
      .object({
        name: z.string().trim().min(2).max(80),
        email: z.string().email(),
        permissions: z
          .array(z.enum(["books.manage", "posts.publish", "orders.manage", "community.reply"]))
          .min(1),
      })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "راجع بيانات الموظف وصلاحياته.");
    const email = s.data.email.toLowerCase();
    if (await User.exists({ email })) return bad(res, 409, "EMAIL_EXISTS", "هذا البريد مسجل بالفعل.");
    const token = crypto.randomBytes(32).toString("hex");
    const invite = await EmployeeInvite.create({
      publisherId: p._id,
      email,
      name: s.data.name,
      permissions: s.data.permissions,
      tokenHash: crypto.createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 48 * 3600000),
    });
    try {
      const safeName = p.name
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/\'/g, "&#39;");
      await sendWorkspaceEmail(
        email,
        "دعوة BOOKVERSE",
        "<p>تمت دعوتك للانضمام إلى " +
          safeName +
          '</p><p><a href="' +
          appLink("accept-invite", token) +
          '">قبول الدعوة وإنشاء الحساب</a></p><p>الدعوة صالحة لمدة 48 ساعة.</p>',
      );
    } catch (error) {
      await EmployeeInvite.deleteOne({ _id: invite._id });
      throw error;
    }
    res
      .status(201)
      .json({ data: { inviteId: invite.id, expiresAt: invite.expiresAt }, message: "تم إرسال الدعوة." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/publishers/employees/accept", inviteLimiter, async (req, res, next) => {
  try {
    const s = z
      .object({ token: z.string().length(64), password: z.string().min(8).max(72) })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "بيانات الدعوة غير صالحة.");
    const hash = crypto.createHash("sha256").update(s.data.token).digest("hex");
    const invite = await EmployeeInvite.findOne({
      tokenHash: hash,
      expiresAt: { $gt: new Date() },
      acceptedAt: null,
      revokedAt: null,
    });
    if (!invite) return bad(res, 400, "INVITE_INVALID", "الدعوة غير صالحة أو منتهية.");
    const user = await User.create({
      name: invite.name,
      email: invite.email,
      passwordHash: await bcrypt.hash(s.data.password, 12),
      role: "publisher_employee",
      emailVerified: false,
      isActive: true,
      tokenVersion: 0,
      publisherId: invite.publisherId,
      publisherPermissions: invite.permissions,
    });
    invite.acceptedAt = new Date();
    await invite.save();
    await issueEmailVerification(user.id, user.email);
    res.status(201).json({
      data: { user: { id: user.id, email: user.email } },
      message: "تم إنشاء الحساب. أكّد بريدك الإلكتروني.",
    });
  } catch (e) {
    if ((e as any)?.code === 11000) return bad(res, 409, "EMAIL_EXISTS", "البريد مسجل بالفعل.");
    next(e);
  }
});
workspaceRouter.get("/publishers/invites", async (req: AuthRequest, res, next) => {
  try {
    const p = await Publisher.findOne({ ownerId: req.auth!.userId });
    if (!p) return bad(res, 403, "FORBIDDEN", "غير مصرح.");
    const invites = await EmployeeInvite.find({
      publisherId: p._id,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select("email name permissions expiresAt createdAt")
      .sort({ createdAt: -1 });
    res.json({ data: { invites } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.delete("/publishers/invites/:id", async (req: AuthRequest, res, next) => {
  try {
    const p = await Publisher.findOne({ ownerId: req.auth!.userId });
    if (!p) return bad(res, 403, "FORBIDDEN", "غير مصرح.");
    const invite = await EmployeeInvite.findOneAndUpdate(
      { _id: req.params.id, publisherId: p._id, acceptedAt: null, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { returnDocument: "after" },
    );
    if (!invite) return bad(res, 404, "NOT_FOUND", "الدعوة غير موجودة أو تم استخدامها.");
    res.json({ message: "تم إلغاء الدعوة." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.patch("/publishers/employees/:id/permissions", async (req: AuthRequest, res, next) => {
  try {
    const p = await Publisher.findOne({ ownerId: req.auth!.userId, status: "approved" });
    if (!p) return bad(res, 403, "FORBIDDEN", "غير مصرح.");
    const s = z
      .object({
        permissions: z
          .array(z.enum(["books.manage", "posts.publish", "orders.manage", "community.reply"]))
          .max(4),
      })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "الصلاحيات غير صالحة.");
    const u = await User.findOneAndUpdate(
      { _id: req.params.id, publisherId: p._id, role: "publisher_employee" },
      { $set: { publisherPermissions: s.data.permissions } },
      { returnDocument: "after" },
    ).select("name email publisherPermissions");
    if (!u) return bad(res, 404, "NOT_FOUND", "الموظف غير موجود.");
    res.json({ data: { employee: u } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.delete("/publishers/employees/:id", async (req: AuthRequest, res, next) => {
  try {
    const p = await Publisher.findOne({ ownerId: req.auth!.userId });
    if (!p) return bad(res, 403, "FORBIDDEN", "غير مصرح.");
    const u = await User.findOneAndUpdate(
      { _id: req.params.id, publisherId: p._id, role: "publisher_employee" },
      { $set: { isActive: false, tokenVersion: Date.now() } },
      { returnDocument: "after" },
    );
    if (!u) return bad(res, 404, "NOT_FOUND", "الموظف غير موجود.");
    res.json({ message: "تم إلغاء وصول الموظف." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/authors", async (req, res, next) => {
  try {
    const authors = await User.find({ role: "author", isActive: true, emailVerified: true })
      .select("name authorProfile")
      .sort({ name: 1 })
      .limit(100);
    res.json({ data: { authors } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post(
  "/publishers/books/import",
  express.json({ limit: "12mb" }),
  async (req: AuthRequest, res, next) => {
    try {
      const p = await getPublisher(req);
      if (!p || !(await allowed(req, String(p._id), "books.manage")))
        return bad(res, 403, "FORBIDDEN", "لا تملك صلاحية استيراد الكتب.");
      const s = z
        .object({ fileName: z.string().max(180), fileBase64: z.string().min(100).max(11000000) })
        .safeParse(req.body);
      if (!s.success) return bad(res, 400, "INVALID_FILE", "ملف Excel غير صالح أو أكبر من الحد المسموح.");
      const buffer = Buffer.from(s.data.fileBase64, "base64");
      if (buffer.length > 8 * 1024 * 1024)
        return bad(res, 413, "FILE_TOO_LARGE", "الحد الأقصى للملف 8 ميجابايت.");
      let rows: any[][];
      try {
        rows = (await readSheet(buffer)).map((row) => row.map((cell) => cell ?? ""));
      } catch {
        return bad(res, 400, "INVALID_FILE", "تعذرت قراءة الملف. ارفع ملف ‎.xlsx سليمًا.");
      }
      if (rows.length < 2 || rows.length > 1001)
        return bad(
          res,
          400,
          "ROW_LIMIT",
          "يجب أن يحتوي الملف على صف عناوين وصف واحد على الأقل، وبحد أقصى 1000 كتاب.",
        );
      const headerAliases: Record<string, string[]> = {
        title: ["title", "booktitle", "bookname", "اسم الكتاب", "عنوان الكتاب"],
        authorName: ["author", "authorname", "writer", "writername", "المؤلف", "الكاتب", "اسم الكاتب"],
        language: ["language", "booklanguage", "اللغة", "لغة الكتاب"],
        translatorName: ["translator", "translatorname", "translatedby", "المترجم", "اسم المترجم"],
        pageCount: ["pages", "pagecount", "numberofpages", "عددالصفحات", "الصفحات"],
        isTranslated: [
          "translated",
          "istranslated",
          "translation",
          "مترجم",
          "هل الكتاب مترجم",
          "حالة الترجمة",
        ],
        category: ["category", "genre", "classification", "التصنيف", "القسم", "الفئة"],
        price: ["price", "bookprice", "السعر", "الثمن"],
        stock: ["stock", "quantity", "availablequantity", "inventory", "المخزون", "الكمية"],
        description: ["description", "summary", "الوصف", "نبذة", "ملخص"],
      };
      const normalizeHeader = (value: any) =>
        String(value ?? "")
          .normalize("NFKC")
          .toLowerCase()
          .replace(/[\u064B-\u065F\u0670]/g, "")
          .replace(/[أإآ]/g, "ا")
          .replace(/ى/g, "ي")
          .replace(/ة/g, "ه")
          .replace(/[^\p{L}\p{N}]+/gu, "");
      const findHeaderColumn = (headers: string[], field: string) => {
        const aliases = headerAliases[field].map(normalizeHeader);
        const matches = headers
          .map((header, index) => (aliases.includes(normalizeHeader(header)) ? index : -1))
          .filter((index) => index >= 0);
        return matches.length === 1 ? matches[0] : -1;
      };
      const requiredKeys = ["title", "authorName", "language", "pageCount", "category", "price", "stock"];
      const headerCandidates = rows.slice(0, Math.min(6, rows.length - 1)).map((row, rowIndex) => {
        const headers = row.map((v: any) => String(v).trim());
        const columns: Record<string, number> = {};
        for (const field of Object.keys(headerAliases)) columns[field] = findHeaderColumn(headers, field);
        const requiredIndexes = requiredKeys.map((key) => columns[key]);
        const valid =
          requiredIndexes.every((index) => index >= 0) &&
          new Set(requiredIndexes).size === requiredIndexes.length;
        return { rowIndex, headers, columns, valid };
      });
      const validCandidates = headerCandidates.filter((candidate) => candidate.valid);
      if (validCandidates.length !== 1)
        return bad(
          res,
          422,
          validCandidates.length ? "AMBIGUOUS_HEADER_ROW" : "MISSING_COLUMNS",
          validCandidates.length
            ? "يوجد أكثر من صف محتمل للعناوين. رتّب الملف بحيث يكون صف العناوين واحدًا في أول الملف."
            : "لم نتعرف على كل الأعمدة المطلوبة. استخدم عناوين واضحة مثل: عنوان الكتاب، المؤلف، اللغة، عدد الصفحات، التصنيف، السعر، المخزون.",
        );
      const selectedHeader = validCandidates[0];
      const h = selectedHeader.rowIndex;
      const headers = selectedHeader.headers;
      const col = (key: string) => selectedHeader.columns[key] ?? -1;
      const value = (row: any[], key: string) => {
        const ix = col(key);
        return ix < 0 ? "" : String(row[ix] ?? "").trim();
      };
      const parsed: any[] = [],
        errors: string[] = [];
      for (let n = h + 1; n < rows.length; n++) {
        const row = rows[n];
        if (!row.some((v: any) => String(v).trim())) continue;
        const title = value(row, "title"),
          authorName = value(row, "authorName"),
          language = value(row, "language"),
          category = value(row, "category"),
          price = Number(value(row, "price").replace(/[,،]/g, "")),
          stock = Number(value(row, "stock").replace(/[,،]/g, "")),
          pages = value(row, "pageCount") ? Number(value(row, "pageCount")) : NaN,
          translatorName = value(row, "translatorName"),
          translatedRaw = value(row, "isTranslated").toLowerCase(),
          isTranslated = !!translatorName || ["yes", "true", "1", "نعم", "مترجم"].includes(translatedRaw);
        if (
          !title ||
          !authorName ||
          !language ||
          !category ||
          !Number.isFinite(price) ||
          price < 0 ||
          !Number.isInteger(stock) ||
          stock < 0 ||
          !Number.isInteger(pages) ||
          pages < 1 ||
          (isTranslated && !translatorName)
        ) {
          errors.push("الصف " + (n + 1) + ": بيانات ناقصة أو رقم غير صالح.");
          continue;
        }
        parsed.push({
          publisherId: p._id,
          title,
          authorName,
          language,
          translatorName,
          isTranslated,
          pageCount: pages,
          category,
          price,
          stock,
          isAvailable: stock > 0,
          description: value(row, "description"),
        });
      }
      if (!parsed.length) return bad(res, 422, "NO_VALID_ROWS", "لم يتم العثور على صفوف كتب صالحة.");
      const inserted = await Book.insertMany(parsed, { ordered: false });
      res.status(201).json({
        data: { created: inserted.length, skipped: errors.length, errors: errors.slice(0, 30) },
        message:
          "تم استيراد " + inserted.length + " كتابًا من بيانات الملف فقط؛ لم تُنشأ أي بيانات من خارج Excel.",
      });
    } catch (e) {
      next(e);
    }
  },
);
workspaceRouter.post("/books", async (req: AuthRequest, res, next) => {
  try {
    const s = z
      .object({
        title: z.string().trim().min(1).max(180),
        authorName: z.string().trim().min(1).max(120),
        authorId: z.string().optional(),
        language: z.string().trim().min(1).max(60),
        translatorName: z.string().max(120).optional(),
        pageCount: z.number().int().positive(),
        isTranslated: z.boolean(),
        boothHall: z.string().max(30).optional(),
        boothNumber: z.string().max(30).optional(),
        description: z.string().max(3000).optional(),
        category: z.string().trim().min(1).max(60),
        coverUrl: webUrl.or(z.literal("")).optional(),
        price: z.number().min(0),
        stock: z.number().int().min(0),
      })
      .refine((v) => !v.isTranslated || !!v.translatorName?.trim(), {
        message: "اسم المترجم مطلوب إذا كان الكتاب مترجمًا.",
      })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "بيانات الكتاب غير صالحة.");
    const p = await getPublisher(req);
    if (!p || !(await allowed(req, String(p._id), "books.manage")))
      return bad(res, 403, "FORBIDDEN", "لا تملك صلاحية إضافة الكتب.");
    let authorId: any = null;
    if (s.data.authorId) {
      if (!validId(s.data.authorId)) return bad(res, 400, "INVALID_AUTHOR", "معرّف الكاتب غير صالح.");
      const author = await User.findOne({
        _id: s.data.authorId,
        role: "author",
        isActive: true,
        emailVerified: true,
      });
      if (!author) return bad(res, 404, "AUTHOR_NOT_FOUND", "حساب الكاتب غير موجود أو غير موثق.");
      authorId = author._id;
    }
    const b = await Book.create({
      ...s.data,
      isTranslated: s.data.isTranslated || !!s.data.translatorName,
      publisherId: p._id,
      authorId,
      isAvailable: s.data.stock > 0,
    });
    res.status(201).json({ data: { book: b } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/notifications", async (req: AuthRequest, res, next) => {
  try {
    const notifications = await Notification.find({ recipientId: req.auth!.userId })
      .sort({ createdAt: -1 })
      .limit(40);
    res.json({ data: { notifications, unread: notifications.filter((x) => !x.readAt).length } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.patch("/notifications/read-all", async (req: AuthRequest, res, next) => {
  try {
    await Notification.updateMany(
      { recipientId: req.auth!.userId, readAt: null },
      { $set: { readAt: new Date() } },
    );
    res.json({ message: "تم تعليم الإشعارات كمقروءة." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/cart/:bookId", async (req: AuthRequest, res, next) => {
  try {
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "هذه الميزة متاحة للقارئ والكاتب فقط.");
    const s = z.object({ quantity: z.number().int().min(1).max(10).default(1) }).safeParse(req.body || {});
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "الكمية غير صالحة.");
    const book = await Book.findOne({
      _id: req.params.bookId,
      isAvailable: true,
      stock: { $gte: s.data.quantity },
    });
    if (!book) return bad(res, 404, "BOOK_UNAVAILABLE", "الكتاب غير متاح.");
    const entry = await CartEntry.findOneAndUpdate(
      { userId: req.auth!.userId, bookId: book._id },
      { $set: { quantity: s.data.quantity } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    );
    res.json({ data: { entry }, message: "أُضيف الكتاب إلى السلة." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/cart", async (req: AuthRequest, res, next) => {
  try {
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "هذه الميزة متاحة للقارئ والكاتب فقط.");
    const items = await CartEntry.find({ userId: req.auth!.userId })
      .populate({ path: "bookId", populate: { path: "publisherId", select: "name" } })
      .sort({ createdAt: -1 });
    res.json({ data: { items } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.delete("/cart/:id", async (req: AuthRequest, res, next) => {
  try {
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "هذه الميزة متاحة للقارئ والكاتب فقط.");
    await CartEntry.deleteOne({ _id: req.params.id, userId: req.auth!.userId });
    res.json({ message: "تم حذف الكتاب من السلة." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/books", async (req, res, next) => {
  try {
    const raw = String(req.query.q || "").slice(0, 80);
    const q = raw
      .split("")
      .map((c) =>
        ".*+?^".includes(c) || c === "$" || "{}()|[]\\".includes(c) ? String.fromCharCode(92) + c : c,
      )
      .join("");
    const filter: any = {
      isAvailable: true,
      $or: [
        { title: { $regex: q, $options: "i" } },
        { authorName: { $regex: q, $options: "i" } },
        { category: { $regex: q, $options: "i" } },
        { language: { $regex: q, $options: "i" } },
      ],
    };
    if (req.query.category) filter.category = String(req.query.category);
    if (req.query.author) filter.authorName = String(req.query.author);
    if (req.query.publisherId && validId(String(req.query.publisherId)))
      filter.publisherId = String(req.query.publisherId);
    const books = await Book.find(filter)
      .populate("publisherId", "name slug boothHall boothNumber")
      .sort({ createdAt: -1 })
      .limit(150);
    res.json({ data: { books } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/posts", async (req: AuthRequest, res, next) => {
  try {
    const s = z
      .object({
        kind: z.enum(["post", "quote", "announcement", "review"]).default("post"),
        title: z.string().max(120).optional(),
        body: z.string().trim().min(1).max(1800),
        quoteSource: z.string().max(180).optional(),
        bookId: z.string().optional(),
      })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "المحتوى غير صالح.");
    let publisherId = null;
    if (["publisher_owner", "publisher_employee"].includes(req.auth!.role)) {
      const p = await getPublisher(req);
      if (!p || !(await allowed(req, String(p._id), "posts.publish")))
        return bad(res, 403, "FORBIDDEN", "لا تملك صلاحية النشر باسم الدار.");
      publisherId = p._id;
    }
    let linkedBook = null;
    if (s.data.bookId) {
      if (!validId(s.data.bookId)) return bad(res, 400, "INVALID_BOOK", "معرّف الكتاب غير صالح.");
      linkedBook = await Book.findById(s.data.bookId);
      if (!linkedBook) return bad(res, 404, "BOOK_NOT_FOUND", "الكتاب المرتبط غير موجود.");
    }
    if (
      req.auth!.role === "author" &&
      s.data.kind === "quote" &&
      (!linkedBook || String(linkedBook.authorId || "") !== req.auth!.userId)
    )
      return bad(res, 403, "QUOTE_NOT_OWNED", "الاقتباس يجب أن يرتبط بكتاب مسجل باسم حسابك ككاتب.");
    const post = await Post.create({
      ...s.data,
      authorId: req.auth!.userId,
      publisherId,
      bookId: linkedBook?._id || null,
    });
    res.status(201).json({ data: { post } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/posts", async (req, res, next) => {
  try {
    const posts = await Post.find()
      .populate("authorId", "name role authorProfile")
      .populate("publisherId", "name slug")
      .populate("bookId", "title authorName")
      .sort({ createdAt: -1 })
      .limit(80);
    const me = (req as AuthRequest).auth!.userId;
    res.json({
      data: {
        posts: posts.map((p: any) => {
          const { likes = [], saves = [], ...rest } = p.toObject();
          return {
            ...rest,
            likeCount: likes.length,
            likedByMe: likes.some((x: any) => String(x) === me),
            savedByMe: saves.some((x: any) => String(x) === me),
          };
        }),
      },
    });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/posts/:id/like", async (req: AuthRequest, res, next) => {
  try {
    const p = await Post.findById(req.params.id);
    if (!p) return bad(res, 404, "NOT_FOUND", "المنشور غير موجود.");
    const has = p.likes.some((x: any) => String(x) === req.auth!.userId);
    await Post.updateOne(
      { _id: p._id },
      has ? { $pull: { likes: req.auth!.userId } } : { $addToSet: { likes: req.auth!.userId } },
    );
    res.json({ data: { liked: !has, likes: Math.max(0, p.likes.length + (has ? -1 : 1)) } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/posts/:id/save", async (req: AuthRequest, res, next) => {
  try {
    const p = await Post.findById(req.params.id);
    if (!p) return bad(res, 404, "NOT_FOUND", "المنشور غير موجود.");
    const has = p.saves.some((x: any) => String(x) === req.auth!.userId);
    await Post.updateOne(
      { _id: p._id },
      has ? { $pull: { saves: req.auth!.userId } } : { $addToSet: { saves: req.auth!.userId } },
    );
    res.json({ data: { saved: !has } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/posts/:id/comments", async (req: AuthRequest, res, next) => {
  try {
    const s = z
      .object({ body: z.string().trim().min(1).max(700), parentId: z.string().optional() })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "التعليق غير صالح.");
    if (!(await Post.exists({ _id: req.params.id }))) return bad(res, 404, "NOT_FOUND", "المنشور غير موجود.");
    if (
      s.data.parentId &&
      (!validId(s.data.parentId) || !(await Comment.exists({ _id: s.data.parentId, postId: req.params.id })))
    )
      return bad(res, 400, "INVALID_PARENT", "الرد مرتبط بتعليق غير صالح.");
    if (req.auth!.role === "publisher_employee") {
      const p = await getPublisher(req);
      if (!p || !(await allowed(req, String(p._id), "community.reply")))
        return bad(res, 403, "FORBIDDEN", "لا تملك صلاحية الرد باسم الدار.");
    }
    const c = await Comment.create({
      postId: req.params.id,
      authorId: req.auth!.userId,
      body: s.data.body,
      parentId: s.data.parentId && validId(s.data.parentId) ? s.data.parentId : null,
    });
    res.status(201).json({ data: { comment: c } });
  } catch (e) {
    next(e);
  }
});

workspaceRouter.patch("/posts/:id", async (req: AuthRequest, res, next) => {
  try {
    const s = z
      .object({
        title: z.string().trim().max(120).optional(),
        body: z.string().trim().min(1).max(1800).optional(),
        quoteSource: z.string().trim().max(180).optional(),
      })
      .refine((v) => v.title !== undefined || v.body !== undefined || v.quoteSource !== undefined)
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "بيانات التعديل غير صالحة.");
    const post = await Post.findById(req.params.id);
    if (!post) return bad(res, 404, "NOT_FOUND", "المنشور غير موجود.");
    let permitted = String(post.authorId) === req.auth!.userId || req.auth!.role === "owner";
    if (!permitted && req.auth!.role === "publisher_owner" && post.publisherId)
      permitted = !!(await Publisher.exists({ _id: post.publisherId, ownerId: req.auth!.userId }));
    if (!permitted) return bad(res, 403, "FORBIDDEN", "يمكنك تعديل المحتوى الذي أنشأته فقط.");
    if (s.data.title !== undefined) post.title = s.data.title;
    if (s.data.body !== undefined) post.body = s.data.body;
    if (s.data.quoteSource !== undefined) post.quoteSource = s.data.quoteSource;
    await post.save();
    res.json({ data: { post }, message: "تم تعديل المنشور." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.delete("/posts/:id", async (req: AuthRequest, res, next) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return bad(res, 404, "NOT_FOUND", "المنشور غير موجود.");
    let permitted = String(post.authorId) === req.auth!.userId || req.auth!.role === "owner";
    if (!permitted && req.auth!.role === "publisher_owner" && post.publisherId)
      permitted = !!(await Publisher.exists({ _id: post.publisherId, ownerId: req.auth!.userId }));
    if (!permitted) return bad(res, 403, "FORBIDDEN", "يمكنك حذف المحتوى الذي أنشأته فقط.");
    await Comment.deleteMany({ postId: post._id });
    await Post.deleteOne({ _id: post._id });
    res.json({ message: "تم حذف المنشور وتعليقاته." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.patch("/posts/:id/comments/:commentId", async (req: AuthRequest, res, next) => {
  try {
    const s = z.object({ body: z.string().trim().min(1).max(700) }).safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "نص التعليق غير صالح.");
    const comment = await Comment.findOne({ _id: req.params.commentId, postId: req.params.id });
    if (!comment) return bad(res, 404, "NOT_FOUND", "التعليق غير موجود.");
    if (String(comment.authorId) !== req.auth!.userId)
      return bad(res, 403, "FORBIDDEN", "يمكنك تعديل تعليقك أنت فقط.");
    comment.body = s.data.body;
    await comment.save();
    res.json({ data: { comment }, message: "تم تعديل التعليق." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.delete("/posts/:id/comments/:commentId", async (req: AuthRequest, res, next) => {
  try {
    const comment = await Comment.findOne({ _id: req.params.commentId, postId: req.params.id });
    if (!comment) return bad(res, 404, "NOT_FOUND", "التعليق غير موجود.");
    if (String(comment.authorId) !== req.auth!.userId)
      return bad(res, 403, "FORBIDDEN", "يمكنك حذف تعليقك أنت فقط.");
    const ids = new Set<string>([String(comment._id)]);
    let frontier: any[] = [comment._id];
    while (frontier.length) {
      const children = await Comment.find({ parentId: { $in: frontier } }).select("_id");
      frontier = [];
      for (const child of children) {
        const id = String(child._id);
        if (!ids.has(id)) {
          ids.add(id);
          frontier.push(child._id);
        }
      }
    }
    await Comment.deleteMany({ _id: { $in: [...ids] } });
    res.json({ message: "تم حذف التعليق والردود المرتبطة به." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/posts/:id/comments", async (req, res, next) => {
  try {
    res.json({
      data: {
        comments: await Comment.find({ postId: req.params.id })
          .populate("authorId", "name role")
          .sort({ createdAt: 1 }),
      },
    });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/follows", async (req: AuthRequest, res, next) => {
  try {
    const s = z
      .object({ targetUserId: z.string().optional(), publisherId: z.string().optional() })
      .refine((v) => Boolean(v.targetUserId) !== Boolean(v.publisherId))
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "حدّد حسابًا واحدًا للمتابعة.");
    if (
      (s.data.targetUserId && !validId(s.data.targetUserId)) ||
      (s.data.publisherId && !validId(s.data.publisherId))
    )
      return bad(res, 400, "INVALID_ID", "المعرّف غير صالح.");
    if (s.data.targetUserId === req.auth!.userId)
      return bad(res, 400, "SELF_FOLLOW", "لا يمكنك متابعة حسابك.");
    if (s.data.targetUserId && !(await User.exists({ _id: s.data.targetUserId, isActive: true })))
      return bad(res, 404, "TARGET_NOT_FOUND", "الحساب غير موجود.");
    if (s.data.publisherId && !(await Publisher.exists({ _id: s.data.publisherId, status: "approved" })))
      return bad(res, 404, "TARGET_NOT_FOUND", "دار النشر غير موجودة.");
    const filter: any = { followerId: req.auth!.userId };
    if (s.data.targetUserId) filter.targetUserId = s.data.targetUserId;
    if (s.data.publisherId) filter.publisherId = s.data.publisherId;
    await Follow.updateOne(filter, { $setOnInsert: filter }, { upsert: true });
    res.json({ message: "تمت المتابعة." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.delete("/follows", async (req: AuthRequest, res, next) => {
  try {
    const s = z
      .object({ targetUserId: z.string().optional(), publisherId: z.string().optional() })
      .refine((v) => Boolean(v.targetUserId) !== Boolean(v.publisherId))
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "حدّد حسابًا واحدًا.");
    if (
      (s.data.targetUserId && !validId(s.data.targetUserId)) ||
      (s.data.publisherId && !validId(s.data.publisherId))
    )
      return bad(res, 400, "INVALID_ID", "المعرّف غير صالح.");
    const f: any = { followerId: req.auth!.userId };
    if (s.data.targetUserId) f.targetUserId = s.data.targetUserId;
    if (s.data.publisherId) f.publisherId = s.data.publisherId;
    await Follow.deleteOne(f);
    res.json({ message: "تم إلغاء المتابعة." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/follows/mine", async (req: AuthRequest, res, next) => {
  try {
    const follows = await Follow.find({ followerId: req.auth!.userId }).select("targetUserId publisherId");
    res.json({ data: { follows } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/shelves", async (req: AuthRequest, res, next) => {
  try {
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "هذه الميزة متاحة للقارئ والكاتب فقط.");
    const entries: any[] = await ShelfEntry.find({ userId: req.auth!.userId })
      .populate({
        path: "bookId",
        populate: { path: "publisherId", select: "name latitude longitude boothHall boothNumber" },
      })
      .sort({ updatedAt: -1 });
    const lat = Number(req.query.lat),
      lng = Number(req.query.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      const rad = (n: number) => (n * Math.PI) / 180;
      const distance = (a: number, b: number) => {
        const dLat = rad(a - lat),
          dLng = rad(b - lng),
          x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(a)) * Math.sin(dLng / 2) ** 2;
        return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
      };
      entries.sort((x, y) => {
        if (x.status !== "wishlist" || y.status !== "wishlist") return 0;
        const p = x.bookId?.publisherId,
          q = y.bookId?.publisherId;
        return (
          (p?.latitude != null && p?.longitude != null ? distance(p.latitude, p.longitude) : Infinity) -
          (q?.latitude != null && q?.longitude != null ? distance(q.latitude, q.longitude) : Infinity)
        );
      });
    }
    res.json({ data: { entries } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/shelves/:bookId/wishlist", async (req: AuthRequest, res, next) => {
  try {
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "هذه الميزة متاحة للقارئ والكاتب فقط.");
    const b = await Book.findById(req.params.bookId);
    if (!b) return bad(res, 404, "NOT_FOUND", "الكتاب غير موجود.");
    let entry = await ShelfEntry.findOne({ userId: req.auth!.userId, bookId: b._id });
    if (entry?.status === "owned")
      return res.json({ data: { entry }, message: "هذا الكتاب موجود بالفعل في كتبي المقتناة." });
    entry = await ShelfEntry.findOneAndUpdate(
      { userId: req.auth!.userId, bookId: b._id },
      { $set: { status: "wishlist" } },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    );
    res.json({ data: { entry } });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.patch("/shelves/:bookId", async (req: AuthRequest, res, next) => {
  try {
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "هذه الميزة متاحة للقارئ والكاتب فقط.");
    const s = z.object({ status: z.enum(["wishlist", "reading", "completed", "owned"]) }).safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "حالة الرف غير صالحة.");
    const entry = await ShelfEntry.findOneAndUpdate(
      { userId: req.auth!.userId, bookId: req.params.bookId },
      { $set: { status: s.data.status } },
      { returnDocument: "after" },
    );
    if (!entry) return bad(res, 404, "NOT_FOUND", "الكتاب غير موجود في رفوفك.");
    res.json({ data: { entry }, message: "تم تحديث الرف." });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.post("/orders/:id/cancel", async (req: AuthRequest, res, next) => {
  let session: mongoose.ClientSession | undefined;
  try {
    session = await mongoose.startSession();
    let order: any = null;
    await session.withTransaction(async () => {
      order = await Order.findOneAndUpdate(
        { _id: req.params.id, buyerId: req.auth!.userId, status: "placed" },
        { $set: { status: "cancelled" } },
        { returnDocument: "after", session },
      );
      if (!order) throw new Error("NOT_CANCELLABLE");
      for (const item of order.items)
        await Book.updateOne(
          { _id: item.bookId },
          { $inc: { stock: item.quantity }, $set: { isAvailable: true } },
          { session },
        );
    });
    res.json({ data: { order }, message: "تم إلغاء الطلب." });
  } catch (e) {
    if ((e as Error).message === "NOT_CANCELLABLE")
      return bad(res, 409, "NOT_CANCELLABLE", "لا يمكن إلغاء الطلب بعد قبوله.");
    next(e);
  } finally {
    await session?.endSession();
  }
});
workspaceRouter.post("/orders", async (req: AuthRequest, res, next) => {
  let session: mongoose.ClientSession | undefined;
  try {
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "هذه الميزة متاحة للقارئ والكاتب فقط.");
    const s = z
      .object({
        publisherId: z.string(),
        items: z
          .array(
            z.object({
              bookId: z.string().regex(/^[a-f\d]{24}$/i),
              quantity: z.number().int().min(1).max(10),
            }),
          )
          .min(1)
          .max(10),
        fulfillment: z.enum(["pickup", "cod"]),
        buyerNote: z.string().max(500).optional(),
      })
      .safeParse(req.body);
    if (!s.success || !validId(s.data.publisherId))
      return bad(res, 400, "VALIDATION_ERROR", "بيانات الطلب غير صالحة.");
    if (new Set(s.data.items.map((i) => i.bookId)).size !== s.data.items.length)
      return bad(res, 400, "DUPLICATE_ITEMS", "لا تكرر الكتاب في نفس الطلب.");
    session = await mongoose.startSession();
    let createdOrder: any = null;
    await session.withTransaction(async () => {
      const p = await Publisher.findOne({ _id: s.data.publisherId, status: "approved" }).session(session!);
      if (!p) throw new Error("PUBLISHER_UNAVAILABLE");
      const items: any[] = [];
      let total = 0;
      for (const i of s.data.items) {
        const b = await Book.findOneAndUpdate(
          { _id: i.bookId, publisherId: p._id, isAvailable: true, stock: { $gte: i.quantity } },
          { $inc: { stock: -i.quantity } },
          { returnDocument: "after", session },
        );
        if (!b) throw new Error("STOCK");
        if (b.stock === 0)
          await Book.updateOne({ _id: b._id }, { $set: { isAvailable: false } }, { session });
        items.push({ bookId: b._id, title: b.title, quantity: i.quantity, unitPrice: b.price });
        total += b.price * i.quantity;
      }
      const [order] = await Order.create(
        [
          {
            buyerId: req.auth!.userId,
            publisherId: p._id,
            items,
            fulfillment: s.data.fulfillment,
            buyerNote: s.data.buyerNote || "",
            total,
            status: "placed",
          },
        ],
        { session },
      );
      createdOrder = order;
      await CartEntry.deleteMany(
        { userId: req.auth!.userId, bookId: { $in: items.map((i) => i.bookId) } },
        { session },
      );
      const staff = await User.find({
        $or: [{ _id: p.ownerId }, { publisherId: p._id, publisherPermissions: "orders.manage" }],
        isActive: true,
      })
        .select("_id")
        .session(session!);
      if (staff.length)
        await Notification.insertMany(
          staff.map((u) => ({
            recipientId: u._id,
            type: "new_order",
            title: "طلب كتاب جديد",
            body: "وصل طلب جديد إلى " + p.name,
            relatedId: order._id,
          })),
          { session },
        );
    });
    res.status(201).json({
      data: { order: createdOrder },
      message: "تم إرسال الطلب؛ لن يُضاف إلى المقتنيات قبل تأكيد الاستلام.",
    });
  } catch (e) {
    if ((e as Error).message === "STOCK") return bad(res, 409, "INSUFFICIENT_STOCK", "الكمية غير متاحة.");
    if ((e as Error).message === "PUBLISHER_UNAVAILABLE")
      return bad(res, 404, "NOT_FOUND", "دار النشر غير متاحة.");
    next(e);
  } finally {
    await session?.endSession();
  }
});
workspaceRouter.get("/orders/mine", async (req: AuthRequest, res, next) => {
  try {
    if (!["reader", "author"].includes(req.auth!.role))
      return bad(res, 403, "ROLE_NOT_ALLOWED", "هذه الميزة متاحة للقارئ والكاتب فقط.");
    res.json({
      data: {
        orders: await Order.find({ buyerId: req.auth!.userId })
          .populate("publisherId", "name")
          .sort({ createdAt: -1 }),
      },
    });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.get("/orders/publisher", async (req: AuthRequest, res, next) => {
  try {
    const p = await getPublisher(req);
    if (!p || !(await allowed(req, String(p._id), "orders.manage")))
      return bad(res, 403, "FORBIDDEN", "لا تملك صلاحية الطلبات.");
    res.json({
      data: {
        orders: await Order.find({ publisherId: p._id })
          .populate("buyerId", "name email")
          .sort({ createdAt: -1 }),
      },
    });
  } catch (e) {
    next(e);
  }
});
workspaceRouter.patch("/orders/:id/status", async (req: AuthRequest, res, next) => {
  let session: mongoose.ClientSession | undefined;
  try {
    const s = z
      .object({ status: z.enum(["accepted", "ready", "out_for_delivery", "delivered", "cancelled"]) })
      .safeParse(req.body);
    if (!s.success) return bad(res, 400, "VALIDATION_ERROR", "الحالة غير صالحة.");
    const o = await Order.findById(req.params.id);
    if (!o) return bad(res, 404, "NOT_FOUND", "الطلب غير موجود.");
    if (!(await allowed(req, String(o.publisherId), "orders.manage")))
      return bad(res, 403, "FORBIDDEN", "لا تملك صلاحية تحديث الطلب.");
    const transitions: Record<string, string[]> = {
      placed: ["accepted", "cancelled"],
      accepted: ["ready", "out_for_delivery", "cancelled"],
      ready: ["delivered"],
      out_for_delivery: ["delivered"],
      delivered: [],
    };
    if (!transitions[o.status]?.includes(s.data.status))
      return bad(res, 409, "INVALID_TRANSITION", "انتقال الحالة غير مسموح.");
    if (o.fulfillment === "pickup" && s.data.status === "out_for_delivery")
      return bad(res, 409, "FULFILLMENT_MISMATCH", "هذا الطلب للاستلام من جناح الدار.");
    if (o.fulfillment === "cod" && s.data.status === "ready")
      return bad(res, 409, "FULFILLMENT_MISMATCH", "هذا الطلب للتوصيل عند الاستلام.");
    session = await mongoose.startSession();
    let updated: any = null;
    await session.withTransaction(async () => {
      updated = await Order.findOneAndUpdate(
        { _id: o._id, status: o.status },
        { $set: { status: s.data.status } },
        { returnDocument: "after", session },
      );
      if (!updated) throw new Error("ORDER_CHANGED");
      if (s.data.status === "cancelled")
        for (const item of updated.items)
          await Book.updateOne(
            { _id: item.bookId },
            { $inc: { stock: item.quantity }, $set: { isAvailable: true } },
            { session },
          );
      await Notification.create(
        [
          {
            recipientId: updated.buyerId,
            type: "order_update",
            title: "تحديث طلبك",
            body:
              "حالة طلبك الآن: " +
              (
                {
                  accepted: "قيد التجهيز",
                  ready: "جاهز للاستلام",
                  out_for_delivery: "خرج للتوصيل",
                  delivered: "تم التسليم",
                  cancelled: "ملغي",
                } as Record<string, string>
              )[s.data.status],
            relatedId: updated._id,
          },
        ],
        { session },
      );
    });
    res.json({ data: { order: updated } });
  } catch (e) {
    if ((e as Error).message === "ORDER_CHANGED")
      return bad(res, 409, "ORDER_CHANGED", "تغيرت حالة الطلب؛ حدّث الصفحة.");
    next(e);
  } finally {
    await session?.endSession();
  }
});
workspaceRouter.post("/orders/:id/confirm-receipt", async (req: AuthRequest, res, next) => {
  let session: mongoose.ClientSession | undefined;
  try {
    session = await mongoose.startSession();
    let order: any = null;
    await session.withTransaction(async () => {
      order = await Order.findOneAndUpdate(
        { _id: req.params.id, buyerId: req.auth!.userId, status: "delivered" },
        { $set: { status: "received", receivedAt: new Date() } },
        { returnDocument: "after", session },
      );
      if (!order) throw new Error("NOT_READY");
      for (const item of order.items)
        await ShelfEntry.updateOne(
          { userId: order.buyerId, bookId: item.bookId },
          { $set: { status: "owned", sourceOrderId: order._id } },
          { upsert: true, setDefaultsOnInsert: true, session },
        );
    });
    res.json({ data: { order }, message: "تم تأكيد الاستلام وإضافة الكتب إلى كتبي المقتناة." });
  } catch (e) {
    if ((e as Error).message === "NOT_READY")
      return bad(res, 409, "NOT_READY", "تأكيد الاستلام متاح بعد تسجيل الطلب كمُسلّم.");
    next(e);
  } finally {
    await session?.endSession();
  }
});
