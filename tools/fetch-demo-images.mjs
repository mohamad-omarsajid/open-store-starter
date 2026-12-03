// Downloads the demo photos (Unsplash, free licence) once, in the sizes the
// site uses, into public/demo/, and writes src/lib/demo-images.json.
// The image loader then serves them from our own server instead of asking
// Unsplash on every visit (faster, no third-party dependency for the demo).
//
//   node tools/fetch-demo-images.mjs
//
// Owner-uploaded images (/uploads/…) and any other image URL are unaffected.
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const OUT = join(ROOT, "public", "demo");
const SOURCES = ["src/data/seed.ts", "src/config/site.ts", "src/config/store.ts", "src/data/admin-preview.ts"];
const SMALL = [256, 420, 640, 828];
const LARGE = [...SMALL, 1280, 1600];
// Photos shown full width (hero slides, banners, department tiles) also get large sizes.
const BIG = new Set([
  "1760337741510-1a4661e036fa",
  "1698308022672-7aba47bf84f9",
  "1764593008677-f909daa03c94",
  "1633655442432-620aa55d7ac1",
  "1516257984-b1b4d707412e",
  "1587155471946-9e8d4d1132fa",
  "1604303768345-038b79a8c47a",
  "1555583743-991174c11425",
]);

const ids = new Set();
for (const f of SOURCES) {
  const s = await readFile(join(ROOT, f), "utf8").catch(() => "");
  for (const m of s.matchAll(/\b(1\d{9,12}-[0-9a-f]{12})\b/g)) ids.add(m[1]);
}
await mkdir(OUT, { recursive: true });
const have = new Set(await readdir(OUT));
const manifest = {};
let fetched = 0;
for (const id of [...ids].sort()) {
  const widths = BIG.has(id) ? LARGE : SMALL;
  manifest[id] = widths;
  for (const w of widths) {
    const name = `${id}-${w}.webp`;
    if (have.has(name)) continue;
    const url = `https://images.unsplash.com/photo-${id}?w=${w}&q=60&fm=webp&fit=crop`;
    for (let attempt = 1; ; attempt++) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        await writeFile(join(OUT, name), Buffer.from(await r.arrayBuffer()));
        fetched++;
        break;
      } catch (e) {
        if (attempt >= 3) throw new Error(`${name}: ${e.message}`);
      }
    }
  }
}
await writeFile(join(ROOT, "src", "lib", "demo-images.json"), JSON.stringify(manifest, null, 0) + "\n");
console.log(`${ids.size} photos, ${fetched} files downloaded, manifest written.`);
