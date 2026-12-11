import { describe, expect, it } from "vitest";
import { DEMO_BUILDS } from "@llm-boxing-arena/engine";
import { bodyFor } from "../src/scene/bodyShape";

describe("body shape from style", () => {
  it("makes slugger style thicker and out-boxer style leaner on the same stats", () => {
    const base = { ...DEMO_BUILDS.swarmer };
    const slug = bodyFor({ ...base, style: "slugger" });
    const out = bodyFor({ ...base, style: "out-boxer" });
    expect(slug.bulk).toBeGreaterThan(out.bulk);
    expect(out.scale).toBeGreaterThan(slug.scale);
  });

  it("stays within IK limits", () => {
    for (const build of Object.values(DEMO_BUILDS)) {
      const { bulk, scale } = bodyFor(build);
      expect(bulk).toBeGreaterThanOrEqual(0.88);
      expect(bulk).toBeLessThanOrEqual(1.12);
      expect(scale).toBeGreaterThan(0.5);
      expect(scale).toBeLessThan(0.65);
    }
  });
});