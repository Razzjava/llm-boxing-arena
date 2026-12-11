// Face wear, hair and rib proof stills + short webm. Needs `npm run build`.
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
const PORT = 4177;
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
  recordVideo: { dir: path.join(proof, "wear-tmp"), size: { width: 1280, height: 720 } },
});
const page = await context.newPage();

async function lockCam(pos, look) {
  await page.evaluate(({ pos, look }) => {
    window.__arena.camLock = { pos, look };
  }, { pos, look });
}

async function clearCam() {
  await page.evaluate(() => {
    delete window.__arena.camLock;
  });
}

async function proofShot(name, fn) {
  await fn();
  await page.waitForTimeout(700);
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
  await page.waitForTimeout(1200);
  await page.addStyleTag({
    content: ".hud-top,.commentary,.controls,.result{visibility:hidden !important;display:none !important}",
  });

  const times = await page.evaluate(() => {
    const { tl, segmentAt } = window.__arena;
    let round10End = tl.duration * 0.7;
    for (const s of tl.segments) {
      if (s.kind === "exchange" && s.round === 10) round10End = s.start + s.duration * 0.62;
    }
    return { fresh: 0, late: round10End };
  });

  const runFace = async (T, name) => {
    await proofShot(name, async () => {
      await page.evaluate((t) => {
        window.__arena.store.T = t;
        window.__arena.store.playing = false;
        window.__arena.setRefVisible?.(false);
        window.__arena.setProofMode("a", true);
      }, T);
      const cam = await page.evaluate(() => {
        const c = window.__arena.faceCamera("a", 1.15);
        if (!c.validate.forwardNearerThanBack) {
          throw new Error("face camera behind head");
        }
        return c;
      });
      await lockCam(cam.pos, cam.look);
    });
    await clearCam();
    await page.evaluate(() => window.__arena.setProofMode(null, false));
  };

  await page.evaluate(() => {
    window.__arena.setCosmeticLook("a", "short", false);
  });
  await runFace(times.fresh, "face-fresh.png");
  await runFace(times.late, "face-late.png");

  await proofShot("ribs-late.png", async () => {
    await page.evaluate((t) => {
      window.__arena.store.T = t;
      window.__arena.store.playing = false;
      window.__arena.setProofMode("a", true);
    }, times.late);
    const torso = await page.evaluate(() => {
      window.__arena.setProofMode("a", true);
      window.__arena.store.playing = false;
      const rig = window.__arena.rigs.a;
      const face = window.__arena.faceCamera("a", 1.28);
      const torsoY = rig.world("torso").y - 0.12;
      return {
        pos: [face.pos[0], torsoY + 0.35, face.pos[2]],
        look: [face.look[0], torsoY, face.look[2]],
      };
    });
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
      window.__arena.setCosmeticLook("b", "buzz", true);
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
      return { pos: [fx + sideX * 3.6, CANVAS_Y + 1.55, fz + sideZ * 3.6], look: [fx, CANVAS_Y + 1.4, fz] };
    });
    await lockCam(cam.pos, cam.look);
  });
  await clearCam();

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
  console.log(`wear proof ok (${(size / 1e6).toFixed(2)}MB, ${dur.toFixed(1)}s)`);
} catch (e) {
  server.kill();
  await browser.close().catch(() => {});
  throw e;
}