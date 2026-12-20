// Every image in the docs must be a real capture of the app.
// public/screenshots/manifest.json is written by vectana's tools/screenshots
// (Playwright against a running instance). This check fails when a page shows
// an image that is not in public/screenshots, or when a file there is missing
// from the manifest or differs from it (generated, drawn or edited by hand).
// Retake with: mise run docs:screenshots -- <vectana-docs>/public/screenshots
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const shots = join(root, "public/screenshots");
const manifest = JSON.parse(readFileSync(join(shots, "manifest.json"), "utf8"));
const allowed = new Set(["/logo.svg"]);
const errors = [];

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

if (manifest.platform !== "darwin") {
  errors.push(`manifest.json: taken on ${manifest.platform ?? "an unknown platform"}, not macOS, so the fonts differ from the app readers see`);
}
if (manifest.dirty) errors.push("manifest.json: taken from a working tree with uncommitted changes");

const files = walk(shots).filter((f) => !f.endsWith("manifest.json"));
for (const file of files) {
  const key = relative(shots, file);
  const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (!(key in manifest.images)) errors.push(`${key}: not produced by tools/screenshots`);
  else if (manifest.images[key] !== hash) errors.push(`${key}: differs from the captured image`);
}
for (const key of Object.keys(manifest.images)) {
  if (!files.some((f) => relative(shots, f) === key)) errors.push(`${key}: listed in manifest.json but missing`);
}

for (const dir of ["public"]) {
  for (const file of walk(join(root, dir))) {
    if (/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file) && !file.startsWith(shots + "/") && !allowed.has("/" + relative(join(root, "public"), file))) {
      errors.push(`${relative(root, file)}: images belong in public/screenshots`);
    }
  }
}

const image = /!\[[^\]]*\]\(([^)\s]+)|<img[^>]*\ssrc=["']([^"']+)["']/g;
for (const file of walk(join(root, "docs")).filter((f) => /\.mdx?$/.test(f))) {
  for (const m of readFileSync(file, "utf8").matchAll(image)) {
    const src = m[1] ?? m[2];
    if (allowed.has(src)) continue;
    const key = src.replace(/^\/screenshots\//, "");
    if (key === src || !(key in manifest.images)) errors.push(`${relative(root, file)}: ${src} is not a captured screenshot`);
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  console.error(`\n${errors.length} problem(s). Retake with: mise run docs:screenshots -- <vectana-docs>/public/screenshots`);
  process.exit(1);
}
console.log(`${Object.keys(manifest.images).length} screenshots match manifest.json (Vectana ${manifest.version}, ${manifest.commit.slice(0, 7)})`);
