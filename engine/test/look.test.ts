import { describe, expect, it } from "vitest";
import { acceptBuild } from "../src/boxer.js";
import { defaultLook, parseLook } from "../src/look.js";
import { OUT } from "./helpers.js";

describe("boxer look parsing", () => {
  it("defaults per corner when look is missing", () => {
    expect(parseLook(undefined, "a")).toEqual(defaultLook("a"));
    expect(parseLook(undefined, "b")).toEqual(defaultLook("b"));
  });

  it("falls back field by field on invalid values", () => {
    expect(parseLook({ skin: "purple", hair: 7, beard: "yes" }, "b")).toEqual({
      skin: defaultLook("b").skin,
      hair: defaultLook("b").hair,
      beard: false,
    });
  });

  it("accepts a valid closed-list look", () => {
    const look = { skin: "dark", hair: "long", beard: true };
    expect(parseLook(look, "a")).toEqual(look);
  });

  it("stores look on the build only when the model sent a look object", () => {
    const without = acceptBuild(OUT, "a");
    expect(without.ok).toBe(true);
    if (without.ok) expect(without.build.look).toBeUndefined();

    const withLook = acceptBuild({ ...OUT, look: { skin: "light", hair: "bald", beard: true } }, "b");
    expect(withLook.ok).toBe(true);
    if (withLook.ok) {
      expect(withLook.build.look).toEqual({ skin: "light", hair: "bald", beard: true });
    }

    const broken = acceptBuild({ ...OUT, look: "nope" }, "a");
    expect(broken.ok).toBe(true);
    if (broken.ok) expect(broken.build.look).toBeUndefined();
  });
});