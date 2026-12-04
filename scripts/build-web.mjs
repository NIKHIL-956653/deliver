// Copies the game's web files into www/ for the Android app (npx cap sync).
// The website itself (GitHub Pages) is served straight from the repo root; this
// script does not change it.
import { cpSync, rmSync, mkdirSync } from "node:fs";
const out = "www";
const files = ["index.html", "style.css", "manifest.json", "sw.js", "js", "icons", "sounds"];
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of files) cpSync(f, `${out}/${f}`, { recursive: true });
console.log(`web files copied to ${out}/`);
