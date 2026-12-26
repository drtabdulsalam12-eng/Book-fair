import { z } from "zod";
import type { Store } from "./store.js";
import type { Permission, Publisher, User } from "./types.js";

export class ApiError extends Error {
  constructor(
    public status: number,
    public ar: string,
    public en: string,
  ) {
    super(en);
  }
}
export const fail = (status: number, ar: string, en: string): never => {
  throw new ApiError(status, ar, en);
};
export const notFound = () => fail(404, "مش موجود.", "Not found.");
export const forbidden = () => fail(403, "مش مسموح لحسابك بالخطوة دي.", "Your account cannot do this.");

export type Llm = {
  text(system: string, prompt: string): Promise<string>;
  readImage(system: string, base64: string, mediaType: string): Promise<string>;
};
export type Deps = {
  store: Store;
  /** Returns false when the message could not be delivered. */
  sendEmail(to: string, subject: string, body: string): Promise<boolean>;
  llm: Llm | null;
  hashRounds: number;
  now(): number;
};

export type Ctx = Deps & {
  user: User | null;
  body: unknown;
  query: Record<string, string>;
  params: Record<string, string>;
  ip: string;
  token: string;
};
type Auth = "public" | "user" | "admin";
export type Route = { method: string; parts: string[]; auth: Auth; handler: (c: Ctx) => Promise<unknown> };

export const routes: Route[] = [];
export function route(method: string, path: string, auth: Auth, handler: Route["handler"]) {
  routes.push({ method, parts: path.split("/").filter(Boolean), auth, handler });
}

export function input<T extends z.ZodType>(c: Ctx, schema: T): z.infer<T> {
  const result = schema.safeParse(c.body);
  if (!result.success) {
    const field = result.error.issues[0]?.path.join(".") || "";
    fail(400, `راجع البيانات${field ? `: ${field}` : ""}`, `Check the input${field ? `: ${field}` : ""}`);
  }
  return result.data as z.infer<T>;
}
export const text = (max: number, min = 1) => z.string().trim().min(min).max(max);
export const optional = (max: number) => z.string().trim().max(max).default("");

export const me = (c: Ctx) => c.user ?? fail(401, "سجّل الدخول الأول.", "Please sign in first.");

/** The publisher the signed-in owner or staff member works for. */
export async function house(c: Ctx, permission?: Permission | "owner", approved = true): Promise<Publisher> {
  const user = me(c);
  const isOwner = user.role === "publisher_owner";
  if (!isOwner && user.role !== "publisher_staff") forbidden();
  if (permission === "owner" && !isOwner) forbidden();
  if (permission && permission !== "owner" && !isOwner && !user.permissions.includes(permission)) forbidden();
  const publisher = await c.store.get<Publisher>("publishers", user.publisherId);
  if (!publisher) return notFound();
  if (approved && publisher.status !== "approved")
    fail(403, "حساب الدار لسه تحت المراجعة.", "The publisher account is still under review.");
  return publisher;
}
