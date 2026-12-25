const ORIGIN = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const TOKEN_KEY = "bookverse_access_token";

// The GitHub Pages build is static. Without an API address, accounts and the catalog cannot work.
export const apiAvailable = import.meta.env.DEV || ORIGIN !== "";

export const session = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (token: string) => sessionStorage.setItem(TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T = { message?: string }>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const token = session.get();
  let response: Response;
  try {
    response = await fetch(`${ORIGIN}/api/v1${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new ApiError("تعذر الوصول إلى الخادم. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى.", 0);
  }
  const json = await response.json().catch(() => null);
  if (!response.ok || json === null) {
    throw new ApiError(json?.error?.message ?? `تعذر تنفيذ الطلب (رمز ${response.status}).`, response.status);
  }
  return json as T;
}

export const errorText = (error: unknown) => (error instanceof Error ? error.message : "تعذر تنفيذ الطلب.");
