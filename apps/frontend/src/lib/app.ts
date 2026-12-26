import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { User } from "../../../backend/src/core/types";
import { api } from "./api";

export type Me = Omit<User, "passwordHash">;
export type BookView = {
  id: string;
  publisherId: string;
  title: string;
  author: string;
  language: string;
  translated: boolean;
  translator: string;
  pages: number;
  category: string;
  about: string;
  price: number;
  available: boolean;
  hasPdf: boolean;
  discount: number;
  readers: number;
  ratings: number;
  rating: number;
  publisher?: { id: string; name: string; booths: { id: string; name: string; hall: string; code: string }[] };
};

export const AppContext = createContext<{
  me: Me | null;
  setMe(me: Me | null): void;
  toast(message: string): void;
  version: number;
  refresh(): void;
}>(null!);
export const useApp = () => useContext(AppContext);

/** Loads a GET path and reloads it whenever something was changed. */
export function useData<T = any>(path: string | null) {
  const { version } = useApp();
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string }>({ path: null });
  useEffect(() => {
    if (!path) return;
    let live = true;
    api<T>("GET", path).then(
      (data) => live && setState({ path, data }),
      (error: Error) => live && setState({ path, error: error.message }),
    );
    return () => void (live = false);
  }, [path, version]);
  const fresh = state.path === path ? state : undefined;
  return { data: fresh?.data, error: fresh?.error, loading: Boolean(path) && !fresh };
}

/** Runs a change, reports failures, and refreshes what is on screen. */
export function useAction() {
  const { toast, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = useCallback(
    async (work: () => Promise<unknown>, done?: string) => {
      if (lock.current) return false;
      lock.current = true;
      setBusy(true);
      try {
        await work();
        if (done) toast(done);
        refresh();
        return true;
      } catch (error) {
        toast((error as Error).message);
        return false;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [toast, refresh],
  );
  return { busy, run };
}

export const go = (path: string) => void (location.hash = path);
export const back = () => (history.length > 1 ? history.back() : go("/"));
export function useRoute() {
  const read = () => location.hash.slice(1) || "/";
  const [url, setUrl] = useState(read);
  useEffect(() => {
    const change = () => {
      setUrl(read());
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  const [path, search] = url.split("?");
  return { path, parts: path.split("/").filter(Boolean), query: new URLSearchParams(search) };
}

/** Device-only preferences (accessibility, the booth the visitor is standing at). */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "") as T;
    } catch {
      return initial;
    }
  });
  const save = useCallback(
    (next: T) => {
      setValue(next);
      localStorage.setItem(key, JSON.stringify(next));
      dispatchEvent(new CustomEvent("bv:stored", { detail: key }));
    },
    [key],
  );
  useEffect(() => {
    const sync = (e: Event) => {
      if ((e as CustomEvent).detail === key) setValue(JSON.parse(localStorage.getItem(key)!) as T);
    };
    addEventListener("bv:stored", sync);
    return () => removeEventListener("bv:stored", sync);
  }, [key]);
  return [value, save] as const;
}

export type Access = {
  size: number;
  contrast: boolean;
  stepFree: boolean;
  voice: boolean;
  vibrate: boolean;
  simple: boolean;
  still: boolean;
};
export const defaultAccess: Access = {
  size: 1,
  contrast: false,
  stepFree: false,
  voice: false,
  vibrate: false,
  simple: false,
  still: false,
};
export type Spot = { hall: string; code: string } | null;
