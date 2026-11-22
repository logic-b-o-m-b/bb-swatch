import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createFakePluginHost } from "@get-bb/plugin-sdk/testing";
import plugin from "../server";
import {
  contrastRatio,
  defaults,
  mergePreferences,
  type PreferencesPatch,
} from "../preferences";
import { buildThemeCss } from "../theme-css";

const source = await readFile(
  new URL("../themes/picasso.css", import.meta.url),
  "utf8",
);
const build = (patch: PreferencesPatch = {}) =>
  buildThemeCss(source, mergePreferences(defaults, patch));

/** Declarations of one top-level block, as a token → value map. */
function tokens(css: string, selector: ":root, .light" | ".dark") {
  const start = css.indexOf(`${selector} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  const body = css.slice(start, css.indexOf("\n}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+): ([^;]+);/g)].map(([, name, value]) => [
      name,
      value,
    ]),
  );
}

describe("generated BB theme", () => {
  it("has BB's light and dark blocks with only resolved custom properties", () => {
    const css = build({ surfaceDepth: "flat", lineStrength: "flat" });
    expect(css).toMatch(/^:root, \.light \{$/m);
    expect(css).toMatch(/^\.dark \{$/m);
    // No runtime hooks or attribute-selected palettes remain.
    expect(css).not.toContain("data-picasso-variant");
    expect(css).not.toMatch(
      /var\(--picasso-(canvas|ink|surface-recessed|primary)/,
    );
    expect(css).not.toContain("color-scheme");
    // Chat gradients stay an element-scoped rule.
    expect(css).toContain(":root[data-picasso-gradients]");

    const light = tokens(css, ":root, .light");
    const dark = tokens(css, ".dark");
    expect(light).toMatchObject({
      "--canvas": "#f4f4fa",
      "--ink": "#1a1a2e",
      "--primary": "#c806bf",
      "--surface-recessed": "#f0f0f8",
      "--border": "#d8d8e8",
    });
    expect(dark).toMatchObject({
      "--canvas": "#06060e",
      "--ink": "#c3c3c8",
      "--primary": "#f788f3",
      "--primary-foreground": "#000000",
      "--border": "#1a1a35",
    });
  });

  it("combines palettes from different families", () => {
    const css = build({
      lightVariant: "catppuccin-latte",
      darkVariant: "tokyo-night",
    });
    expect(css).toContain("Catppuccin Latte (light), Tokyo Night (dark)");
    expect(tokens(css, ":root, .light")).toMatchObject({
      "--canvas": "#eff1f5",
      "--ink": "#4c4f69",
      "--primary": "#8839ef",
    });
    expect(tokens(css, ".dark")).toMatchObject({
      "--canvas": "#1a1b26",
      "--ink": "#c0caf5",
      "--primary": "#7aa2f7",
      "--file-accent": "#7aa2f7",
    });
  });

  it("bakes remembered accents with a readable foreground", () => {
    const css = build({
      darkVariant: "tokyo-night",
      themeAccents: { "tokyo-night": "#ffee00", "tokyo-day": "#ffee00" },
      lightVariant: "tokyo-day",
    });
    expect(tokens(css, ".dark")).toMatchObject({
      "--primary": "#ffee00",
      "--primary-foreground": "#000000",
    });
    // Light themes always put white on the accent.
    expect(tokens(css, ":root, .light")).toMatchObject({
      "--primary": "#ffee00",
      "--primary-foreground": "#ffffff",
    });
  });

  it("applies custom colors only to the mode of the edited variant", () => {
    const css = build({
      surfaceDepth: "flat",
      lineStrength: "flat",
      darkVariant: "nord-dark",
      themeVariant: "nord-dark",
      customColors: true,
      backgroundColor: "#101010",
      panelColor: "#202020",
      textColor: "#e0e0e0",
      accentColor: "#ff8800",
    });
    expect(tokens(css, ".dark")).toMatchObject({
      "--canvas": "#101010",
      "--background": "#101010",
      "--surface-recessed": "#202020",
      "--popover": "#202020",
      "--ink": "#e0e0e0",
      "--primary": "#ff8800",
      "--primary-foreground": "#101010",
      // Nord Dark's own line strength carried over to the custom colors.
      "--border": "#272b32",
    });
    const light = tokens(css, ":root, .light");
    expect(light["--canvas"]).toBe("#f4f4fa");
    expect(light["--background"]).toBeUndefined();
  });
});

describe("custom colors keep the palette's line strength", () => {
  it("leaves lines unchanged when custom colors start from the palette", () => {
    for (const variant of [
      "ayu-dark",
      "devstack-dark",
      "nord-light",
      "tokyo-night",
    ] as const) {
      const mode = variant.endsWith("light") ? ":root, .light" : ".dark";
      const slot =
        mode === ".dark" ? { darkVariant: variant } : { lightVariant: variant };
      const plain = tokens(
        build({ ...slot, surfaceDepth: "flat", lineStrength: "flat" }),
        mode,
      );
      const custom = tokens(
        build({
          ...slot,
          surfaceDepth: "flat",
          lineStrength: "flat",
          themeVariant: variant,
          customColors: true,
          backgroundColor: plain["--canvas"],
          panelColor: plain["--surface-recessed"],
          textColor: plain["--ink"],
          accentColor: plain["--primary"],
        }),
        mode,
      );
      const channel = (hex: string, i: number) =>
        parseInt(hex.slice(i, i + 2), 16);
      for (const i of [1, 3, 5])
        expect(
          Math.abs(
            channel(custom["--border"], i) - channel(plain["--border"], i),
          ),
          variant,
        ).toBeLessThanOrEqual(3);
    }
  });
});

describe("hierarchy", () => {
  const ramp = [
    "--card",
    "--popover",
    "--muted",
    "--secondary",
    "--accent",
    "--sidebar",
    "--surface-recessed",
    "--state-hover",
    "--border",
    "--border-seam",
    "--border-hairline",
    "--input",
    "--sidebar-border",
  ];
  it("leaves BB's neutral ramp to BB with subtle surfaces and normal lines", () => {
    for (const block of [":root, .light", ".dark"] as const) {
      const t = tokens(
        build({ surfaceDepth: "subtle", lineStrength: "normal" }),
        block,
      );
      for (const name of ramp)
        expect(t[name], `${block} ${name}`).toBeUndefined();
      // Anchors, accent, text tiers and status stay Picasso's.
      expect(t).toHaveProperty("--canvas");
      expect(t).toHaveProperty("--ink");
      expect(t).toHaveProperty("--primary");
      expect(t).toHaveProperty("--muted-foreground");
      expect(t).toHaveProperty("--success");
    }
  });

  it("scales BB's recipes for strong surfaces and soft or strong lines", () => {
    const strong = tokens(
      build({ surfaceDepth: "strong", lineStrength: "strong" }),
      ".dark",
    );
    expect(strong["--sidebar"]).toBe(
      "color-mix(in oklch, var(--ink) 7.7%, var(--canvas))",
    );
    expect(strong["--state-hover"]).toBe(
      "color-mix(in oklab, var(--ink) 24.8%, transparent)",
    );
    expect(strong["--border"]).toBe(
      "color-mix(in oklch, var(--ink) 29.1%, var(--canvas))",
    );
    const soft = tokens(
      build({ surfaceDepth: "subtle", lineStrength: "soft" }),
      ":root, .light",
    );
    expect(soft["--border-seam"]).toBe(
      "color-mix(in oklch, var(--ink) 6.7%, var(--canvas))",
    );
    expect(soft["--sidebar"]).toBeUndefined();
  });

  it("sets the sidebar surface and custom overrides", () => {
    expect(
      tokens(build({ sidebarSurface: "canvas" }), ".dark")["--sidebar"],
    ).toBe("var(--canvas)");
    expect(
      tokens(build({ sidebarSurface: "panel" }), ".dark")["--sidebar"],
    ).toBe("#111122");
    const dark = tokens(
      build({
        customColors: true,
        themeVariant: "devstack-dark",
        backgroundColor: "#06060e",
        panelColor: "#111122",
        textColor: "#c3c3c8",
        accentColor: "#f788f3",
        sidebarColor: "#0b0b17",
        raisedColor: "#17172e",
        lineColor: "#2c2c52",
      }),
      ".dark",
    );
    expect(dark).toMatchObject({
      "--sidebar": "#0b0b17",
      "--popover": "#17172e",
      "--border": "#2c2c52",
      "--border-seam": "color-mix(in oklch, #2c2c52 65%, var(--canvas))",
    });
  });
});

it.each(["devstack-dark", "linear-dark"] as const)(
  "keeps %s body text below the OLED contrast ceiling",
  (darkVariant) => {
    const t = tokens(build({ darkVariant }), ".dark");
    const ratio = contrastRatio(t["--ink"], t["--canvas"]);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    expect(ratio).toBeLessThanOrEqual(12);
  },
);

describe("status colors", () => {
  it("keeps every status text variant readable on the canvas", () => {
    for (const [light, dark] of [
      ["devstack-light", "devstack-dark"],
      ["ayu-light", "ayu-dark"],
      ["nord-light", "nord-dark"],
      ["linear-light", "linear-dark"],
    ] as const) {
      const css = build({ lightVariant: light, darkVariant: dark });
      for (const block of [":root, .light", ".dark"] as const) {
        const t = tokens(css, block);
        for (const name of [
          "--success-foreground",
          "--warning-text",
          "--destructive-text",
        ])
          expect(
            contrastRatio(t[name], t["--canvas"]),
            `${light}/${dark} ${block} ${name}`,
          ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("derives readable text from custom status fills", () => {
    const t = tokens(
      build({
        customColors: true,
        themeVariant: "devstack-light",
        backgroundColor: "#f4f4fa",
        panelColor: "#f0f0f8",
        textColor: "#1a1a2e",
        accentColor: "#c806bf",
        warningColor: "#ffd000",
        mergedColor: "#a371f7",
      }),
      ":root, .light",
    );
    expect(t["--warning"]).toBe("#ffd000");
    expect(t["--warning-text"]).not.toBe("#ffd000");
    expect(
      contrastRatio(t["--warning-text"], "#f4f4fa"),
    ).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t["--pr-merged"], "#f4f4fa")).toBeGreaterThanOrEqual(
      3,
    );
  });
});

describe("gradient intensity", () => {
  it("is per palette: the palette strength is 85% and scales from 0 to 100%", () => {
    const glow = (
      patch: PreferencesPatch,
      block: ":root, .light" | ".dark" = ".dark",
    ) => tokens(build(patch), block)["--picasso-glow-primary"];
    expect(glow({})).toBe("rgba(0, 187, 255, 0.11)");
    expect(glow({ themeGradientIntensity: { "devstack-dark": 1 } })).toBe(
      "rgba(0, 187, 255, 0.129)",
    );
    expect(glow({ themeGradientIntensity: { "devstack-dark": 0 } })).toBe(
      "rgba(0, 187, 255, 0)",
    );
    // Another palette's setting does not leak into this one.
    expect(
      glow({ themeGradientIntensity: { "devstack-dark": 0 } }, ":root, .light"),
    ).toBe("rgba(0, 100, 190, 0.25)");
  });

  it("merges per-palette updates and clears with null", () => {
    let prefs = mergePreferences(defaults, {
      themeGradientIntensity: { "ayu-dark": 0.5 },
    });
    prefs = mergePreferences(prefs, {
      themeGradientIntensity: { "nord-light": 1 },
    });
    expect(prefs.themeGradientIntensity).toEqual({
      "ayu-dark": 0.5,
      "nord-light": 1,
    });
    prefs = mergePreferences(prefs, {
      themeGradientIntensity: { "ayu-dark": null },
    });
    expect(prefs.themeGradientIntensity).toEqual({ "nord-light": 1 });
  });
});

describe("fonts and steps", () => {
  it("writes app fonts to the light block only when enabled", () => {
    expect(
      tokens(build({ font: "Sora" }), ":root, .light")["--font-sans"],
    ).toBeUndefined();
    const css = build({
      appFonts: true,
      font: "Sora",
      codeFont: "JetBrains Mono",
      terminalFont: "Berkeley Mono",
    });
    expect(tokens(css, ":root, .light")).toMatchObject({
      "--font-sans": '"Sora", "Inter Variable", Inter, sans-serif',
      "--font-mono":
        '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
      "--font-terminal": '"Berkeley Mono", ui-monospace, Menlo, monospace',
    });
    expect(tokens(css, ".dark")["--font-sans"]).toBeUndefined();
  });

  it("uses the theme file color for steps", () => {
    expect(tokens(build(), ".dark")["--timeline-accent"]).toBe(
      "var(--file-accent)",
    );
  });
});

describe("file colors", () => {
  it("overrides both palette file tokens independently", () => {
    const css = build({
      themeFileLinkColors: {
        "devstack-light": "#123456",
        "devstack-dark": "#abcdef",
      },
    });
    expect(tokens(css, ":root, .light")["--file-accent"]).toBe("#123456");
    expect(tokens(css, ".dark")["--file-accent"]).toBe("#abcdef");
  });
  it("uses the custom picker value for the edited palette", () => {
    const css = build({ customColors: true, fileLinkColor: "#123456" });
    expect(tokens(css, ".dark")["--file-accent"]).toBe("#123456");
    expect(tokens(css, ":root, .light")["--file-accent"]).not.toBe("#123456");
  });
});

describe("server theme file", () => {
  it("rewrites the BB theme when a palette changes and keeps the code pair", async () => {
    const dataDir = await mkdtemp(join(tmpdir(), "picasso-theme-"));
    const { bb, harness } = createFakePluginHost({
      pluginId: "picasso",
      dataDir,
    });
    const themeFile = join(dataDir, "theme", "picasso", "theme.css");
    try {
      plugin(bb);
      await harness.behavior.callRpc("setCodeTheme", { dark: "dracula" });
      await harness.behavior.callRpc("update", { darkVariant: "ayu-dark" });
      const css = await readFile(themeFile, "utf8");
      expect(tokens(css, ".dark")["--canvas"]).toBe("#10141c");
      expect(tokens(css, ":root, .light")["--canvas"]).toBe("#f4f4fa");
      const manifest = JSON.parse(
        await readFile(join(dataDir, "theme", "picasso", "theme.json"), "utf8"),
      );
      expect(manifest.codeTheme.dark).toBe("dracula");

      await harness.behavior.callRpc("update", {
        themeFileLinkColors: { "ayu-dark": "#123456" },
      });
      const updatedCss = await readFile(themeFile, "utf8");
      expect(tokens(updatedCss, ".dark")["--file-accent"]).toBe("#123456");

      // Non-palette preferences leave the file alone.
      await harness.behavior.callRpc("update", { fontSize: 16 });
      expect(await readFile(themeFile, "utf8")).toBe(updatedCss);
    } finally {
      await harness.lifecycle.dispose();
      await rm(dataDir, { recursive: true, force: true });
    }
  });

  it("keeps theme-level settings and palettes on Restore defaults", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    try {
      plugin(bb);
      await harness.behavior.callRpc("update", {
        darkVariant: "nord-dark",
        surfaceDepth: "strong",
        lineStrength: "soft",
        sidebarSurface: "panel",
        appFonts: true,
        fontSize: 18,
      });
      expect(await harness.behavior.callRpc("reset", null)).toMatchObject({
        darkVariant: "nord-dark",
        surfaceDepth: "strong",
        lineStrength: "soft",
        sidebarSurface: "panel",
        appFonts: false,
        fontSize: 15,
      });
    } finally {
      await harness.lifecycle.dispose();
    }
  });

  it("migrates a single saved variant to the palette for its mode", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    try {
      await bb.storage.kv.set("preferences", { themeVariant: "ayu-dark" });
      plugin(bb);
      expect(await harness.behavior.callRpc("get", null)).toMatchObject({
        themeVariant: "ayu-dark",
        darkVariant: "ayu-dark",
        lightVariant: "devstack-light",
      });
    } finally {
      await harness.lifecycle.dispose();
    }
  });
});
