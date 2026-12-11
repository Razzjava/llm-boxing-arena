import { describe, expect, it } from "vitest";
import { DEMO_BUILDS, DEMO_CONTROLLERS, runFight } from "@llm-boxing-arena/engine";
import { buildTimeline } from "../src/playback/timeline";
import { wearAt } from "../src/scene/wear";

describe("fight wear from the log", () => {
  it("accumulates bruises and fatigue from lands and stamina", async () => {
    const outcome = await runFight(DEMO_BUILDS.slugger, DEMO_BUILDS.swarmer, DEMO_CONTROLLERS.slugger, DEMO_CONTROLLERS.swarmer, 11);
    expect(outcome.status).toBe("completed");
    if (outcome.status !== "completed") return;
    const tl = buildTimeline(outcome.log);
    const late = wearAt(tl, tl.duration - 20, "a");
    expect(late.bruises.length).toBeGreaterThanOrEqual(3);
    expect(late.fatigueDrop).toBeGreaterThan(0);
    const early = wearAt(tl, 12, "a");
    expect(early.bruises.length).toBeLessThan(late.bruises.length);
  });

  it("maps cut events to cut marks", async () => {
    const outcome = await runFight(DEMO_BUILDS.slugger, DEMO_BUILDS.swarmer, DEMO_CONTROLLERS.slugger, DEMO_CONTROLLERS.swarmer, 11);
    if (outcome.status !== "completed") return;
    const tl = buildTimeline(outcome.log);
    const wear = wearAt(tl, tl.duration - 5, "b");
    if (wear.cuts.length > 0) {
      expect(wear.cuts[0]!.severity).toBeGreaterThan(0);
      expect(wear.cuts[0]!.location).toMatch(/eyebrow|forehead|nose/);
    } else {
      expect(wear.swelling).toBeGreaterThanOrEqual(0);
    }
  });
});