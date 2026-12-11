// Robes, kits, wear late in seed 11. Needs `npm run build`. Writes proof/character-*.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(here, "..", "app");
const proof = path.join(here, "..", "proof");
fs.mkdirSync(proof, { recursive: true });
const PORT = 4176;
const BASE = `http://localhost:${PORT}`;

const viteBin = path.join(here, "..", "node_modules", "vite", "bin", "vite.js");
const server = spawn(process.execPath, [viteBin, "preview", "--port", String(PORT), "--strictPort"], {
  cwd: appDir,
  stdio: ["ignore", "pipe", "pipe"],
});
for (let i = 0; i < 40; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {
    /* booting */
  }
  await new Promise((r) => setTimeout(r, 250));
}

const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  recordVideo: { dir: path.join(proof, "character-tmp"), size: { width: 1280, height: 720 } },
});
const page = await context.newPage();

try {
  await page.goto(BASE + "/?e2e");
  await page.fill("[data-testid=seed]", "11");
  await page.selectOption("[data-testid=source-red]", "demo");
  await page.selectOption("[data-testid=demo-red]", "slugger");
  await page.selectOption("[data-testid=demo-blue]", "swarmer");
  await page.click("[data-testid=start-fight]");
  await page.waitForSelector("[data-testid=watch]", { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.addStyleTag({ content: ".hud-top,.commentary,.controls{visibility:hidden !important}" });

  const tl = await page.evaluate(() => {
    window.__arena.store.playing = false;
    window.__arena.store.autoReplay = false;
    return window.__arena.tl.duration;
  });

  async function shot(name, T) {
    await page.evaluate((t) => {
      window.__arena.store.T = t;
      window.__arena.store.playing = false;
    }, T);
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(proof, name), type: "png" });
  }

  await shot("character-01-robe-walkin.png", 3.2);
  await shot("character-02-kits.png", 9.5);
  await shot("character-03-bodies.png", 12);
  await shot("character-04-wear-late.png", tl - 25);

  await page.evaluate(() => {
    window.__arena.store.T = 0;
    window.__arena.store.playing = true;
    window.__arena.store.rate = 4;
  });
  await page.waitForTimeout(9000);
  await page.evaluate(() => {
    window.__arena.store.playing = false;
  });
  await page.waitForTimeout(400);

  const rawVideo = await page.video().path();
  await context.close();
  await browser.close();
  server.kill();

  const out = path.join(proof, "character-demo.webm");
  execFileSync(
    "ffmpeg",
    ["-y", "-i", rawVideo, "-t", "18", "-vf", "scale=960:540", "-c:v", "libvpx-vp9", "-b:v", "480k", "-maxrate", "520k", "-an", out],
    { stdio: "inherit" },
  );
  const size = fs.statSync(out).size;
  const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], { encoding: "utf8" }).trim());
  if (size > 4_000_000) throw new Error(`video ${size} bytes > 4MB`);
  if (dur > 25) throw new Error(`video ${dur}s > 25s`);
  console.log(`proof ok: ${out} (${(size / 1e6).toFixed(2)}MB, ${dur.toFixed(1)}s)`);
} catch (e) {
  server.kill();
  await browser.close().catch(() => {});
  throw e;
}