// Robe walk-in, corner kits, waistbands and body shapes for seed 11. Needs `npm run build`.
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
const CY = 1.0;

function inFrontOf(pos, yaw, dist, lookY, camLift = 0.06) {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  return {
    cam: [pos.x + fx * dist + rx * 0.28, CY + lookY + camLift, pos.z + fz * dist + rz * 0.28],
    look: [pos.x + fx * 0.05, CY + lookY, pos.z + fz * 0.05],
  };
}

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

async function lockCam(pos, look) {
  await page.evaluate(
    ({ pos, look }) => {
      window.__arena.camLock = { pos, look };
    },
    { pos, look },
  );
}

async function clearCam() {
  await page.evaluate(() => {
    delete window.__arena.camLock;
  });
}

async function shot(name, T, pos, look) {
  await page.evaluate((t) => {
    window.__arena.store.T = t;
    window.__arena.store.playing = false;
    window.__arena.setRefVisible?.(false);
  }, T);
  if (pos) await lockCam(pos, look);
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(proof, name), type: "png" });
  if (pos) await clearCam();
}

try {
  await page.goto(BASE + "/?e2e");
  await page.fill("[data-testid=seed]", "11");
  await page.selectOption("[data-testid=source-red]", "demo");
  await page.selectOption("[data-testid=demo-red]", "slugger");
  await page.selectOption("[data-testid=demo-blue]", "outBoxer");
  await page.click("[data-testid=start-fight]");
  await page.waitForSelector("[data-testid=watch]", { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.addStyleTag({ content: ".hud-top,.commentary,.controls{visibility:hidden !important}" });
  await page.evaluate(() => {
    window.__arena.store.playing = false;
    window.__arena.store.autoReplay = false;
    window.__arena.setRefVisible?.(false);
  });

  const marks = await page.evaluate(() => {
    const { tl, layoutAt } = window.__arena;
    const bandT = 9.35;
    const mid = layoutAt(tl, bandT);
    return { bandT, band: mid.a, am: mid.a, bm: mid.b };
  });

  await shot("character-01-robe-walkin.png", 3.0, [0, CY + 1.55, 6.4], [0, CY + 1.05, 0]);

  const fx = (marks.am.pos.x + marks.bm.pos.x) / 2;
  const fz = (marks.am.pos.z + marks.bm.pos.z) / 2;
  const sepX = marks.bm.pos.x - marks.am.pos.x;
  const sepZ = marks.bm.pos.z - marks.am.pos.z;
  const sideLen = Math.hypot(sepX, sepZ) || 1;
  const sideX = sepZ / sideLen;
  const sideZ = -sepX / sideLen;
  await shot("character-02-looks-front.png", 9.35, [fx + sideX * 3.8, CY + 1.58, fz + sideZ * 3.8], [fx, CY + 1.42, fz]);

  const bandSide = marks.band;
  const bs = inFrontOf(bandSide.pos, bandSide.yaw, 2.1, 0.93);
  await shot("character-03-waistband.png", 9.35, bs.cam, bs.look);

  for (const old of [
    "character-04-wear-torso.png",
    "character-05-wear-face-damaged.png",
    "character-06-wear-face-fresh.png",
    "character-02-kits.png",
    "character-03-bodies.png",
    "character-04-wear-late.png",
  ]) {
    try {
      fs.unlinkSync(path.join(proof, old));
    } catch {
      /* already removed */
    }
  }

  await page.evaluate(() => window.__arena.setRefVisible?.(true));
  await clearCam();
  await page.evaluate(() => {
    window.__arena.store.T = 0;
    window.__arena.store.playing = true;
    window.__arena.store.rate = 4;
  });
  await page.waitForTimeout(9000);
  await page.evaluate(() => {
    window.__arena.store.playing = false;
  });
  await page.waitForTimeout(300);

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