// The browser demo runs the same rules as the server against a local database.
// Everything here is made-up sample data and stays on the visitor's device.
import { createUser } from "../../../backend/src/core/auth";
import { seed } from "../../../backend/src/core/seed";
import type { Ctx, Deps } from "../../../backend/src/core/http";
import { handle, type Request } from "../../../backend/src/core/index";
import { MemoryStore, type Data } from "../../../backend/src/core/store";
import { idbGet, idbSet } from "./idb";

export const DEMO_PASSWORD = "bookverse-demo";
export const DEMO_ACCOUNTS = [
  ["reader@demo.bookverse", "قارئة", "Reader"],
  ["author@demo.bookverse", "كاتب", "Author"],
  ["publisher@demo.bookverse", "دار نشر", "Publisher"],
  ["staff@demo.bookverse", "عامل الدار", "Staff"],
  ["owner@demo.bookverse", "مالك التطبيق", "App owner"],
] as const;

let deps: Promise<Deps> | null = null;
export let onDemoMail: (body: string) => void = () => {};
export const listenDemoMail = (listener: (body: string) => void) => void (onDemoMail = listener);

async function start(): Promise<Deps> {
  const saved = await idbGet<Data>("demo-v1").catch(() => undefined);
  let timer = 0;
  const store: MemoryStore = new MemoryStore(saved ?? {}, () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => void idbSet("demo-v1", store.data).catch(() => {}), 150);
  });
  const d: Deps = {
    store,
    hashRounds: 1000,
    now: Date.now,
    sendEmail: async (_to, _subject, body) => {
      onDemoMail(body);
      return true;
    },
  };
  if (!saved) {
    await createUser(d as Ctx, { name: "مالك التطبيق", email: "owner@demo.bookverse", role: "admin", verified: true }, DEMO_PASSWORD);
    await seed(d, DEMO_PASSWORD);
  }
  return d;
}

export async function demoRequest(request: Request) {
  deps ??= start();
  return handle(await deps, request);
}

