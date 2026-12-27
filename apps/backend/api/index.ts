import type { IncomingMessage, ServerResponse } from "node:http";
import { boot } from "../src/boot.js";

let app: ReturnType<typeof boot> | undefined;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  app ??= boot().catch((error) => {
    app = undefined;
    throw error;
  });
  (await app)(req, res);
}
