import { lang, tr } from "./i18n";

const base = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "");
/** Without a server address the published site runs as a local demo. */
export const isDemo = !base && (import.meta.env.PROD || import.meta.env.VITE_DEMO === "1");

export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

let token = localStorage.getItem("bv.token") ?? "";
export const hasSession = () => Boolean(token);
export function setToken(value: string) {
  token = value;
  if (value) localStorage.setItem("bv.token", value);
  else {
    localStorage.removeItem("bv.token");
    for (const key of Object.keys(localStorage)) if (key.startsWith("bv.cache:")) localStorage.removeItem(key);
  }
}

async function send(method: string, path: string, body?: unknown) {
  if (isDemo) {
    const [route, search] = path.split("?");
    const { demoRequest } = await import("./demo");
    return demoRequest({ method, path: route, query: Object.fromEntries(new URLSearchParams(search)), body, token });
  }
  const response = await fetch(`${base ?? ""}/api/v1${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

/** GET answers are kept on the device so the fair still works on a weak network. */
export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const key = `bv.cache:${path}`;
  const cacheable = method === "GET" && !isDemo && !path.startsWith("/files") && !path.endsWith("/pdf");
  let result;
  try {
    result = await send(method, path, body);
  } catch {
    const saved = cacheable && localStorage.getItem(key);
    if (saved) return JSON.parse(saved) as T;
    throw new RequestError(tr("مفيش اتصال بالإنترنت دلوقتي.", "You are offline."), 0);
  }
  if (result.status >= 400) {
    const message = (result.body as Record<string, string> | null)?.[lang];
    if (result.status === 401 && path !== "/auth/login") {
      setToken("");
      dispatchEvent(new Event("bv:signed-out"));
    }
    throw new RequestError(message ?? tr("الخدمة ما ردّتش، جرّب تاني.", "The service did not answer. Try again."), result.status);
  }
  if (cacheable) {
    try {
      localStorage.setItem(key, JSON.stringify(result.body));
    } catch {
      /* storage full: the app keeps working online */
    }
  }
  return result.body as T;
}

export const fileToBase64 = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
/** Phone photos are large; they are reduced on the device before being sent. */
async function shrink(file: File) {
  if (file.size <= 1024 * 1024) return file;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: image.width * scale, height: image.height * scale });
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
}
export async function upload(kind: "doc" | "pdf" | "ticket", file: File) {
  if (file.type.startsWith("image/")) file = await shrink(file);
  if (file.size > 3 * 1024 * 1024) throw new RequestError(tr("أقصى حجم ٣ ميجا.", "3 MB at most."), 400);
  return api<{ id: string; name: string }>("POST", "/files", {
    kind,
    name: file.name.slice(0, 150),
    type: file.type,
    data: await fileToBase64(file),
  });
}
