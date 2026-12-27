import { ApiError, routes, type Ctx, type Deps } from "./http.js";
import { userFromToken } from "./auth.js";
import "./catalog.js";
import "./reader.js";
import "./publisher.js";
import "./community.js";
import "./admin.js";
import "./assistant.js";

export type Request = {
  method: string;
  path: string;
  query?: Record<string, string>;
  body?: unknown;
  token?: string;
  ip?: string;
};
export type Response = { status: number; body: unknown };

/** One entry point for every API call, used by the server, the tests and the browser demo. */
export async function handle(deps: Deps, request: Request): Promise<Response> {
  const parts = request.path.split("/").filter(Boolean);
  const found = routes
    .filter((r) => r.method === request.method && r.parts.length === parts.length)
    .filter((r) => r.parts.every((p, i) => p.startsWith(":") || p === parts[i]))
    // Literal segments win over parameters: /posts/saved before /posts/:id.
    .sort(
      (a, b) => a.parts.filter((p) => p.startsWith(":")).length - b.parts.filter((p) => p.startsWith(":")).length,
    )[0];
  if (!found) return { status: 404, body: { ar: "المسار غير موجود.", en: "No such route." } };
  try {
    const user = await userFromToken(deps, request.token ?? "");
    if (found.auth !== "public" && !user) throw new ApiError(401, "سجّل الدخول الأول.", "Please sign in first.");
    // Sample accounts are shared by every visitor.
    if (user?.email.endsWith("@demo.bookverse")) {
      const path = found.parts.join("/");
      const closed = path === "me" && request.method === "DELETE";
      const readOnly = user.email === "try-admin@demo.bookverse";
      if (closed || (readOnly && ((request.method !== "GET" && path !== "auth/logout") || /^(files|admin\/(queue|publishers))/.test(path))))
        throw new ApiError(403, "الحساب ده للتجربة والعرض بس.", "This sample account cannot do that.");
    }
    if (found.auth === "admin" && user!.role !== "admin")
      throw new ApiError(403, "للإدارة فقط.", "Administrators only.");
    const params = Object.fromEntries(
      found.parts.flatMap((p, i) => (p.startsWith(":") ? [[p.slice(1), decodeURIComponent(parts[i])]] : [])),
    );
    const ctx: Ctx = {
      ...deps,
      user,
      params,
      body: request.body ?? {},
      query: request.query ?? {},
      ip: request.ip ?? "",
      token: request.token ?? "",
    };
    return { status: 200, body: (await found.handler(ctx)) ?? null };
  } catch (error) {
    if (error instanceof ApiError) return { status: error.status, body: { ar: error.ar, en: error.en } };
    console.error(error);
    return { status: 500, body: { ar: "حصلت مشكلة من عندنا.", en: "Something went wrong on our side." } };
  }
}
export type { Deps } from "./http.js";
