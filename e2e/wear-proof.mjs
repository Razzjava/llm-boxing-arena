// Face wear, hair and rib proof stills + short webm. Needs `npm run build`.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(here, "..", "app");
const proof = path.join(here, "..", "proof");
fs.mkdirSync(proof, { recursive: true });
const PORT = 4177;
const BASE = `http://localhost:${PORT}`;

function cropMeanAbsDiff(fileA, fileB, cx = 0.5, cy = 0.45, w = 0.35, h = 0.45) {
  const a = PNG.sync.read(fs.readFileSync(fileA));
  const b = PNG.sync.read(fs.readFileSync(fileB));
  const x0 = Math.floor(a.width * (cx - w / 2));
  const y0 = Math.floor(a.height * (cy - h / 2));
  const x1 = Math.floor(a.width * (cx + w / 2));
  const y1 = Math.floor(a.height * (cy + h / 2));
  let sum = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * a.width + x) << 2;
      sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
      n++;
    }
  }
  return sum / (n * 3);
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
  recordVideo: { dir: path.join(proof, "wear-tmp"), size: { width: 1280, height: 720 } },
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

async function proofShot(name, fn) {
  await fn();
  await page.waitForTimeout(850);
  await page.screenshot({ path: path.join(proof, name), type: "png" });
}

try {
  await page.goto(BASE + "/?e2e");
  await page.fill("[data-testid=seed]", "11");
  await page.selectOption("[data-testid=source-red]", "demo");
  await page.selectOption("[data-testid=demo-red]", "slugger");
  await page.selectOption("[data-testid=demo-blue]", "swarmer");
  await page.click("[data-testid=start-fight]");
  await page.waitForSelector("[data-testid=watch]", { timeout: 30000 });
  await page.waitForFunction(() => typeof window.__arena?.setCosmeticLook === "function", { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.addStyleTag({
    content: ".hud-top,.commentary,.controls,.result{visibility:hidden !important;display:none !important}",
  });

  const times = await page.evaluate(() => {
    const { tl } = window.__arena;
    let late = tl.duration * 0.65;
    for (const s of tl.segments) {
      if (s.kind === "exchange" && s.round === 10) late = s.start + s.duration * 0.88;
    }
    return { fresh: 0, late };
  });

  const runFace = async (side, T, name) => {
    await proofShot(name, async () => {
      await page.evaluate(
        ({ side, t }) => {
          window.__arena.store.T = t;
          window.__arena.store.playing = false;
          window.__arena.setRefVisible?.(false);
          window.__arena.setProofMode(side, true);
          window.__arena.syncProofWear?.(side);
        },
        { side, t: T },
      );
      const cam = await page.evaluate(
        ({ side, t }) => {
          const w = window.__arena.wearIntensity(side, window.__arena.store.T);
          const c = window.__arena.faceCamera(side, 1.2);
          if (!c.validate.forwardNearerThanBack) throw new Error("face camera behind head");
          if (!c.validate.forwardInsideFrame) throw new Error("face forward outside frame");
          if (t > 1 && w <= 0.08) throw new Error(`wear intensity ${w} too low at late T for side ${side}`);
          const peak = window.__arena.wearCanvasPeak(side);
          if (t > 1 && peak < 25) throw new Error(`wear canvas peak ${peak} too low for side ${side}`);
          return { cam: c, wear: w, peak };
        },
        { side, t: T },
      );
      await lockCam(cam.cam.pos, cam.cam.look);
    });
    await clearCam();
    await page.evaluate(() => window.__arena.setProofMode(null, false));
  };

  await page.evaluate(() => {
    window.__arena.setCosmeticLook("a", "short", false);
    window.__arena.setCosmeticLook("b", "buzz", true);
  });

  await runFace("a", times.fresh, "face-red-fresh.png");
  await runFace("a", times.late, "face-red-late.png");
  await runFace("b", times.fresh, "face-blue-fresh.png");
  await runFace("b", times.late, "face-blue-late.png");

  const faceCrop = [0.5, 0.5, 0.28, 0.38];
  const diffRed = cropMeanAbsDiff(
    path.join(proof, "face-red-fresh.png"),
    path.join(proof, "face-red-late.png"),
    ...faceCrop,
  );
  const diffBlue = cropMeanAbsDiff(
    path.join(proof, "face-blue-fresh.png"),
    path.join(proof, "face-blue-late.png"),
    ...faceCrop,
  );
  if (diffRed < 6) throw new Error(`face-red fresh vs late too similar (mean diff ${diffRed.toFixed(2)})`);
  if (diffBlue < 6) throw new Error(`face-blue fresh vs late too similar (mean diff ${diffBlue.toFixed(2)})`);

  const wearRegions = await page.evaluate(
    ({ late }) => ({
      red: window.__arena.wearCanvasEyeVsChin("a", late),
      blue: window.__arena.wearCanvasEyeVsChin("b", late),
    }),
    { late: times.late },
  );
  for (const [label, r] of [
    ["red", wearRegions.red],
    ["blue", wearRegions.blue],
  ]) {
    if (r.eye <= r.chin) throw new Error(`${label}: eye wear ${r.eye.toFixed(1)} must exceed chin ${r.chin.toFixed(1)}`);
  }

  await proofShot("ribs-late.png", async () => {
    await page.evaluate((t) => {
      window.__arena.store.T = t;
      window.__arena.store.playing = false;
      window.__arena.setProofMode("a", true);
      window.__arena.syncProofWear("a");
    }, times.late);
    const torso = await page.evaluate(() => window.__arena.torsoProofCamera("a", 1.35));
    await lockCam(torso.pos, torso.look);
  });
  await clearCam();
  await page.evaluate(() => window.__arena.setProofMode(null, false));

  await proofShot("looks-front.png", async () => {
    await page.evaluate((t) => {
      window.__arena.store.T = t;
      window.__arena.store.playing = false;
      window.__arena.setRefVisible?.(false);
      window.__arena.setProofMode(null, false);
      window.__arena.setCosmeticLook("a", "long", false);
      window.__arena.setCosmeticLook("b", "medium", true);
    }, times.late * 0.35 + 9);
    const cam = await page.evaluate(() => {
      const { tl, layoutAt, CANVAS_Y } = window.__arena;
      const T = window.__arena.store.T;
      const mid = layoutAt(tl, T);
      const am = mid.a;
      const bm = mid.b;
      const fx = (am.pos.x + bm.pos.x) / 2;
      const fz = (am.pos.z + bm.pos.z) / 2;
      const sepX = bm.pos.x - am.pos.x;
      const sepZ = bm.pos.z - am.pos.z;
      const sideLen = Math.hypot(sepX, sepZ) || 1;
      const sideX = sepZ / sideLen;
      const sideZ = -sepX / sideLen;
      return { pos: [fx + sideX * 3.5, CANVAS_Y + 1.58, fz + sideZ * 3.5], look: [fx, CANVAS_Y + 1.42, fz] };
    });
    await lockCam(cam.pos, cam.look);
  });
  await clearCam();

  for (const old of ["face-fresh.png", "face-late.png"]) {
    try {
      fs.unlinkSync(path.join(proof, old));
    } catch {
      /* gone */
    }
  }

  await page.evaluate(() => {
    window.__arena.setProofMode(null, false);
    window.__arena.store.T = 0;
    window.__arena.store.playing = true;
    window.__arena.store.rate = 5;
  });
  await page.waitForTimeout(8000);
  await page.evaluate(() => {
    window.__arena.store.playing = false;
  });

  const rawVideo = await page.video().path();
  await context.close();
  await browser.close();
  server.kill();

  const out = path.join(proof, "wear-demo.webm");
  execFileSync(
    "ffmpeg",
    ["-y", "-i", rawVideo, "-t", "18", "-vf", "scale=960:540", "-c:v", "libvpx-vp9", "-b:v", "480k", "-maxrate", "520k", "-an", out],
    { stdio: "inherit" },
  );
  const size = fs.statSync(out).size;
  const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], { encoding: "utf8" }).trim());
  if (size > 4_000_000) throw new Error(`video ${size} bytes > 4MB`);
  if (dur > 25) throw new Error(`video ${dur}s > 25s`);
  console.log(
    `wear proof ok (${(size / 1e6).toFixed(2)}MB, ${dur.toFixed(1)}s, redΔ=${diffRed.toFixed(1)}, blueΔ=${diffBlue.toFixed(1)}, ` +
      `redEye=${wearRegions.red.eye.toFixed(1)}>chin=${wearRegions.red.chin.toFixed(1)}, ` +
      `blueEye=${wearRegions.blue.eye.toFixed(1)}>chin=${wearRegions.blue.chin.toFixed(1)})`,
  );
} catch (e) {
  server.kill();
  await browser.close().catch(() => {});
  throw e;
}