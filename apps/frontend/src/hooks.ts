import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "./api";

/** Loads one endpoint and keeps its loading and error state next to the data. */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (path === null) return;
    let stale = false;
    api<{ data: T }>(path)
      .then((result) => !stale && (setData(result.data), setError("")))
      .catch((e) => !stale && setError(errorText(e)));
    return () => {
      stale = true;
    };
  }, [path, version]);

  // Only the first load shows a placeholder; reloads keep the current content on screen.
  const loading = path !== null && data === null && !error;
  return { data, error, loading, reload };
}

/** Runs a write request and reports the server's answer. */
export function useAction(after?: () => void) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; ok: boolean } | null>(null);

  async function run(path: string, method = "POST", body?: unknown) {
    setBusy(true);
    setNotice(null);
    try {
      const result = await api(path, method, body);
      setNotice({ text: result.message ?? "تم الحفظ.", ok: true });
      after?.();
      return true;
    } catch (e) {
      setNotice({ text: errorText(e), ok: false });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, notice, setNotice, run };
}
