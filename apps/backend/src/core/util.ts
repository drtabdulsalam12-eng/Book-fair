const hex = (bytes: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const encode = (s: string) => new TextEncoder().encode(s);

export const randomHex = (bytes = 16) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", encode(s)));

export function randomCode(length: number, alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ") {
  return [...crypto.getRandomValues(new Uint32Array(length))].map((n) => alphabet[n % alphabet.length]).join("");
}

async function derive(password: string, salt: string, rounds: number) {
  const key = await crypto.subtle.importKey("raw", encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: encode(salt), iterations: rounds },
      key,
      256,
    ),
  );
}
export async function hashPassword(password: string, rounds: number) {
  const salt = randomHex(16);
  return `${rounds}.${salt}.${await derive(password, salt, rounds)}`;
}
export async function checkPassword(password: string, stored: string) {
  const [rounds, salt, hash] = stored.split(".");
  return Boolean(hash) && (await derive(password, salt, Number(rounds))) === hash;
}

/** Folds Arabic spelling variants and digits so search matches what people type. */
export function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .trim();
}

export const words = (value: string) => value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Same word, allowing one slip in words of four letters or more. */
export function similar(a: string, b: string) {
  const [x, y] = [a.replace(/^ال(?=\S{3,})/, ""), b.replace(/^ال(?=\S{3,})/, "")];
  if (x === y) return true;
  if (x.length < 4 || Math.abs(x.length - y.length) > 1) return false;
  let i = 0;
  while (x[i] === y[i]) i++;
  return (
    x.slice(i + 1) === y.slice(i + 1) || x.slice(i + 1) === y.slice(i) || x.slice(i) === y.slice(i + 1)
  );
}
