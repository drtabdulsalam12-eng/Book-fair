// Copies the cover-reading engine next to the site, so photos are read on the device with no outside service.
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const folder = (name) => dirname(require.resolve(`${name}/package.json`));
const out = new URL("../public/ocr/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
copyFileSync(join(folder("tesseract.js"), "dist/worker.min.js"), join(out, "worker.min.js"));
const core = folder("tesseract.js-core");
for (const file of readdirSync(core))
  if (/lstm\.wasm(\.js)?$|lstm\.js$/.test(file)) copyFileSync(join(core, file), join(out, file));
for (const lang of ["ara", "eng"])
  copyFileSync(
    join(folder(`@tesseract.js-data/${lang}`), `4.0.0_best_int/${lang}.traineddata.gz`),
    join(out, `${lang}.traineddata.gz`),
  );
