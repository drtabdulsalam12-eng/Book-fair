import { CATEGORIES, LANGUAGES } from "../../../backend/src/core/types";

export type Lang = "ar" | "en";
export const lang: Lang = localStorage.getItem("bv.lang") === "en" ? "en" : "ar";
document.documentElement.lang = lang;
document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";

export const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
export function switchLang() {
  localStorage.setItem("bv.lang", lang === "ar" ? "en" : "ar");
  location.reload();
}
export const num = (n: number) => n.toLocaleString(lang === "ar" ? "ar-EG" : "en-GB");
export const when = (ms: number) =>
  new Date(ms).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

const label = (list: readonly (readonly [string, string, string])[], id: string) => {
  const row = list.find((x) => x[0] === id);
  return row ? tr(row[1], row[2]) : "";
};
export const categoryName = (id: string) => label(CATEGORIES, id);
export const languageName = (id: string) => label(LANGUAGES, id);
export const categoryOptions = () => CATEGORIES.map(([id, ar, en]) => [id, tr(ar, en)] as [string, string]);
export const languageOptions = () => LANGUAGES.map(([id, ar, en]) => [id, tr(ar, en)] as [string, string]);
export const hallName = (id: string) => `${tr("الصالة", "Hall")} ${num(Number(id)) || id}`;
export const booth = (hall: string, code: string) => `${hallName(hall)}، ${tr("جناح", "booth")} ${code}`;
