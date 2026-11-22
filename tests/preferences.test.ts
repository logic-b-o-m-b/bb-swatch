import { describe, expect, it } from "vitest";
import {
  composePatches,
  defaults,
  mergePreferences,
  withoutConfirmed,
  type PreferencesPatch,
} from "../preferences";

describe("preference patches", () => {
  const patches: PreferencesPatch[] = [
    { surfaceDepth: "strong", themeAccents: { "devstack-dark": "#112233" } },
    {
      fontSize: 19,
      themeAccents: { "devstack-dark": null, "tokyo-day": "#445566" },
    },
    {
      surfaceDepth: "flat",
      themeFileLinkColors: { "tokyo-day": null },
      themeGradientIntensity: { "devstack-dark": 0.5 },
    },
    { themeGradientIntensity: { "devstack-dark": null, "tokyo-day": 0.2 } },
  ];
  it("composes sequential writes without changing their semantics or inputs", () => {
    const base = mergePreferences(defaults, {
      themeFileLinkColors: { "tokyo-day": "#112233" },
    });
    const original = structuredClone(patches);
    for (const a of patches)
      for (const b of patches) {
        expect(mergePreferences(base, composePatches(a, b))).toEqual(
          mergePreferences(mergePreferences(base, a), b),
        );
      }
    expect(patches).toEqual(original);
    expect(
      composePatches(null, patches[1]).themeAccents?.["devstack-dark"],
    ).toBeNull();
  });
  it("removes only confirmed fields and variants, retaining deletions", () => {
    const unsaved = composePatches(patches[1], patches[2]);
    expect(
      withoutConfirmed(unsaved, {
        fontSize: 20,
        themeAccents: { "tokyo-day": null },
      }),
    ).toEqual({
      surfaceDepth: "flat",
      themeAccents: { "devstack-dark": null },
      themeFileLinkColors: { "tokyo-day": null },
      themeGradientIntensity: { "devstack-dark": 0.5 },
    });
    expect(withoutConfirmed(unsaved, unsaved)).toBeNull();
    expect(withoutConfirmed(null, patches[0])).toBeNull();
    expect(withoutConfirmed(unsaved, { themeAccents: {} })).toEqual(unsaved);
  });
});
