import type { Preferences } from "./preferences";
import { contrastRatio, defaultGradientIntensity } from "./preferences";
import { themeVariants, type ThemeVariant } from "./theme-variants";

/**
 * Builds the BB theme file from the Picasso palette source.
 *
 * `themes/picasso.css` keeps every palette as a `:root[data-picasso-variant]`
 * block on top of a base `:root` block (Picasso Dark). BB expects one file with
 * light values in `:root, .light` and dark values in `.dark`.
 *
 * BB derives its whole neutral ramp (surfaces, borders, sidebar, hover states)
 * from `--canvas` and `--ink`. By default Picasso therefore writes only the
 * anchors, accent, text tiers and status colors and leaves the ramp to BB.
 * "Strong"/"Soft" scale BB's own recipes; "Flat" writes the classic Picasso
 * palette values instead.
 */

type Declarations = Map<string, string>;
type Mode = "Light" | "Dark";

const declaration = /(--[\w-]+)\s*:\s*([^;]+);/g;

function parseDeclarations(body: string): Declarations {
  const result: Declarations = new Map();
  for (const [, name, value] of body.matchAll(declaration))
    result.set(name, value.trim());
  return result;
}

export function parsePaletteSource(css: string) {
  const base = /^:root\s*\{([^}]*)\}/m.exec(css);
  if (!base) throw new Error("Picasso palette source has no base :root block");
  const variants = new Map<string, Declarations>();
  let end = base.index + base[0].length;
  for (const match of css.matchAll(
    /^:root\[data-picasso-variant="([\w-]+)"\]\s*\{([^}]*)\}/gm,
  )) {
    variants.set(match[1], parseDeclarations(match[2]));
    end = Math.max(end, match.index + match[0].length);
  }
  return {
    base: parseDeclarations(base[1]),
    variants,
    // Gradient rules and anything else that is not a palette block.
    rules: css.slice(end).trim(),
  };
}

// --- color helpers (sRGB hex) ---

const isHex = (value: string | undefined): value is string =>
  !!value && /^#[0-9a-f]{6}$/i.test(value);

function mixHex(a: string, b: string, amountOfB: number) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(channel(a, i) * (1 - amountOfB) + channel(b, i) * amountOfB)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** The color, moved toward white/black just enough to read on `surface`. */
export function readableOn(color: string, surface: string, minimum = 4.5) {
  if (contrastRatio(color, surface) >= minimum) return color.toLowerCase();
  const target =
    contrastRatio("#ffffff", surface) >= contrastRatio("#000000", surface)
      ? "#ffffff"
      : "#000000";
  for (let step = 1; step <= 20; step++) {
    const candidate = mixHex(color, target, step / 20);
    if (contrastRatio(candidate, surface) >= minimum) return candidate;
  }
  return target;
}

/**
 * How much of `text` is mixed into `background` to get `mixed` (0–1), so a
 * palette's line strength can be carried over to custom colors.
 */
export function mixAmount(mixed: string, background: string, text: string) {
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  let sum = 0;
  let weight = 0;
  for (const i of [1, 3, 5]) {
    const span = channel(text, i) - channel(background, i);
    if (Math.abs(span) < 24) continue; // too close to measure on this channel
    sum +=
      ((channel(mixed, i) - channel(background, i)) / span) * Math.abs(span);
    weight += Math.abs(span);
  }
  return weight ? Math.min(0.5, Math.max(0, sum / weight)) : undefined;
}

/**
 * Moves a palette color along with custom background and text: each channel
 * shifts by the background's change, weighted by how close the color sits to
 * the background, plus the text's change for the rest. Unchanged anchors give
 * the palette color back exactly, tint included.
 */
export function followAnchors(
  color: string,
  from: { background: string; text: string },
  to: { background: string; text: string },
) {
  const t = mixAmount(color, from.background, from.text) ?? 0;
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const value =
          channel(color, i) +
          (channel(to.background, i) - channel(from.background, i)) * (1 - t) +
          (channel(to.text, i) - channel(from.text, i)) * t;
        return Math.max(0, Math.min(255, Math.round(value)))
          .toString(16)
          .padStart(2, "0");
      })
      .join("")
  );
}

function onFill(fill: string, mode: Mode) {
  // Light themes always use white on the accent; otherwise pick the stronger.
  return mode === "Light" ||
    contrastRatio(fill, "#ffffff") >= contrastRatio(fill, "#000000")
    ? "#ffffff"
    : "#000000";
}

// --- BB's ramp recipes (from BB's base stylesheet), per mode ---

const surfaceTokens = [
  "--card",
  "--popover",
  "--surface-raised",
  "--surface-raised-solid",
  "--surface-recessed",
  "--surface-recessed-solid",
  "--surface-recessed-soft-solid",
  "--muted",
  "--secondary",
  "--accent",
  "--sidebar",
  "--sidebar-accent",
  "--state-hover",
  "--state-active",
  "--surface-selected",
] as const;
const lineTokens = [
  "--border",
  "--border-hairline",
  "--border-seam",
  "--input",
  "--sidebar-border",
] as const;

type Recipe = {
  percent: { Light: number; Dark: number };
  space: "oklch" | "oklab";
  into: "canvas" | "transparent";
};
const surfaceRecipes: Record<string, Recipe> = {
  "--secondary": {
    percent: { Light: 8, Dark: 13 },
    space: "oklch",
    into: "canvas",
  },
  "--accent": {
    percent: { Light: 8, Dark: 13 },
    space: "oklch",
    into: "canvas",
  },
  "--muted": {
    percent: { Light: 11, Dark: 16 },
    space: "oklch",
    into: "canvas",
  },
  "--surface-recessed": {
    percent: { Light: 6, Dark: 6 },
    space: "oklab",
    into: "transparent",
  },
  "--surface-recessed-solid": {
    percent: { Light: 6, Dark: 6 },
    space: "oklab",
    into: "canvas",
  },
  "--surface-recessed-soft-solid": {
    percent: { Light: 4.2, Dark: 4.2 },
    space: "oklch",
    into: "canvas",
  },
  "--surface-raised": {
    percent: { Light: 2.5, Dark: 2.5 },
    space: "oklab",
    into: "transparent",
  },
  "--surface-raised-solid": {
    percent: { Light: 2.5, Dark: 2.5 },
    space: "oklab",
    into: "canvas",
  },
  "--state-hover": {
    percent: { Light: 5.9, Dark: 13.8 },
    space: "oklab",
    into: "transparent",
  },
  "--state-active": {
    percent: { Light: 11.8, Dark: 22.5 },
    space: "oklab",
    into: "transparent",
  },
  "--sidebar": {
    percent: { Light: 2.2, Dark: 4.3 },
    space: "oklch",
    into: "canvas",
  },
  "--sidebar-accent": {
    percent: { Light: 8, Dark: 12 },
    space: "oklch",
    into: "canvas",
  },
};
const lineRecipes: Record<string, Recipe> = {
  "--border": {
    percent: { Light: 14, Dark: 19.4 },
    space: "oklch",
    into: "canvas",
  },
  "--border-hairline": {
    percent: { Light: 14.7, Dark: 21 },
    space: "oklch",
    into: "canvas",
  },
  "--border-seam": {
    percent: { Light: 9.5, Dark: 11 },
    space: "oklch",
    into: "canvas",
  },
  "--input": {
    percent: { Light: 29.5, Dark: 32.6 },
    space: "oklch",
    into: "canvas",
  },
  "--sidebar-border": {
    percent: { Light: 14, Dark: 18.1 },
    space: "oklch",
    into: "canvas",
  },
};

function recipe({ percent, space, into }: Recipe, mode: Mode, scale: number) {
  const value = Math.min(60, Math.round(percent[mode] * scale * 10) / 10);
  return `color-mix(in ${space}, var(--ink) ${value}%, ${into === "canvas" ? "var(--canvas)" : "transparent"})`;
}

const surfaceScale = { flat: 0, subtle: 1, strong: 1.8 } as const;
const lineScale = { flat: 0, soft: 0.7, normal: 1, strong: 1.5 } as const;

export function resolveVariantTokens(
  source: ReturnType<typeof parsePaletteSource>,
  variant: ThemeVariant,
  prefs: Preferences,
): Declarations {
  const palette = themeVariants[variant];
  const mode: Mode = palette.mode;
  const custom = prefs.customColors && prefs.themeVariant === variant;
  const customAccent = prefs.themeAccents[variant];
  const background = custom ? prefs.backgroundColor : palette.backgroundColor;
  const panel = custom ? prefs.panelColor : palette.panelColor;
  const text = custom ? prefs.textColor : palette.textColor;
  const accent = custom ? prefs.accentColor : (customAccent ?? palette.accent);

  const tokens: Declarations = new Map(source.base);
  for (const [name, value] of source.variants.get(variant) ?? [])
    tokens.set(name, value);

  // These used to arrive from runtime --picasso-* properties on <html>.
  const runtime: Record<string, (fallback: string) => string> = {
    "--picasso-canvas": () => background,
    "--picasso-ink": () => text,
    "--picasso-surface-recessed": () => panel,
    "--picasso-primary": () => accent,
    "--picasso-primary-foreground": (fallback) =>
      custom
        ? mode === "Light"
          ? "#ffffff"
          : background
        : customAccent
          ? onFill(accent, mode)
          : fallback,
  };
  for (const [name, value] of tokens) {
    tokens.set(
      name,
      value.replace(
        /var\((--picasso-[\w-]+)\s*,\s*([^)]+)\)/g,
        (whole, token: string, fallback: string) =>
          runtime[token]?.(fallback.trim()) ?? whole,
      ),
    );
  }

  // Chat gradients: the palette alphas are the 85% point of the intensity scale.
  for (const name of ["--picasso-glow-primary", "--picasso-glow-secondary"]) {
    const glow = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/.exec(
      tokens.get(name) ?? "",
    );
    if (!glow) continue;
    const strength =
      prefs.themeGradientIntensity[variant] ?? defaultGradientIntensity;
    const alpha = Math.min(
      1,
      (Number(glow[4]) * strength) / defaultGradientIntensity,
    );
    tokens.set(
      name,
      `rgba(${glow[1]}, ${glow[2]}, ${glow[3]}, ${Math.round(alpha * 1000) / 1000})`,
    );
  }

  // The palette's own line color, captured before custom colors apply.
  const paletteBorder = tokens.get("--border");

  if (custom) {
    // Classic custom colors: the flat values below survive only with "Flat"
    // depth/lines; otherwise BB's ramp derives from the new anchors.
    const set: Record<string, string> = {
      "--background": background,
      "--card": background,
      "--popover": panel,
      "--foreground": text,
      "--card-foreground": text,
      "--popover-foreground": text,
      "--muted": panel,
      "--secondary": panel,
      "--accent": panel,
      "--accent-foreground": text,
      "--muted-foreground": `color-mix(in srgb, ${text} 75%, ${background})`,
      // The palette's line color, moved with the custom anchors.
      "--border": isHex(paletteBorder)
        ? followAnchors(
            paletteBorder,
            { background: palette.backgroundColor, text: palette.textColor },
            { background, text },
          )
        : `color-mix(in srgb, ${text} 22%, ${background})`,
    };
    for (const [name, value] of Object.entries(set)) tokens.set(name, value);
  }

  // Surfaces: flat keeps the palette values; otherwise BB's recipes apply.
  if (prefs.surfaceDepth !== "flat") {
    for (const name of surfaceTokens) tokens.delete(name);
    if (prefs.surfaceDepth === "strong")
      for (const [name, r] of Object.entries(surfaceRecipes))
        tokens.set(name, recipe(r, mode, surfaceScale.strong));
  }
  if (prefs.lineStrength !== "flat") {
    for (const name of lineTokens) tokens.delete(name);
    if (prefs.lineStrength !== "normal")
      for (const [name, r] of Object.entries(lineRecipes))
        tokens.set(name, recipe(r, mode, lineScale[prefs.lineStrength]));
  }

  // Sidebar surface choice, then the explicit custom color.
  if (prefs.sidebarSurface === "canvas")
    tokens.set("--sidebar", "var(--canvas)");
  if (prefs.sidebarSurface === "panel") tokens.set("--sidebar", panel);
  if (custom && prefs.sidebarColor) tokens.set("--sidebar", prefs.sidebarColor);
  if (custom && prefs.raisedColor) {
    for (const name of ["--popover", "--card", "--surface-raised-solid"])
      tokens.set(name, prefs.raisedColor);
  }
  if (custom && prefs.lineColor) {
    for (const name of ["--border", "--border-hairline", "--sidebar-border"])
      tokens.set(name, prefs.lineColor);
    tokens.set(
      "--border-seam",
      `color-mix(in oklch, ${prefs.lineColor} 65%, var(--canvas))`,
    );
    tokens.set(
      "--input",
      `color-mix(in oklch, ${prefs.lineColor} 80%, var(--ink))`,
    );
  }

  // Status colors: fills from the palette or custom colors; every text variant
  // must read on the canvas (BB asks ~4.5:1 for these).
  const status = (fill: string, customFill: string) =>
    custom && customFill ? customFill : tokens.get(fill);
  const success = status("--success", prefs.successColor);
  const warning = status("--warning", prefs.warningColor);
  const danger = status("--destructive", prefs.dangerColor);
  if (isHex(success)) {
    tokens.set("--success", success.toLowerCase());
    const current = tokens.get("--success-foreground");
    const base =
      custom && prefs.successColor
        ? success
        : isHex(current)
          ? current
          : success;
    tokens.set("--success-foreground", readableOn(base, background));
  }
  if (isHex(warning)) {
    tokens.set("--warning", warning.toLowerCase());
    const current = tokens.get("--warning-text");
    const base =
      custom && prefs.warningColor
        ? warning
        : isHex(current)
          ? current
          : warning;
    tokens.set("--warning-text", readableOn(base, background));
  }
  if (isHex(danger)) {
    tokens.set("--destructive", danger.toLowerCase());
    tokens.set("--destructive-foreground", onFill(danger, "Dark"));
    const current = tokens.get("--destructive-text");
    const base =
      custom && prefs.dangerColor ? danger : isHex(current) ? current : danger;
    tokens.set("--destructive-text", readableOn(base, background));
  }
  if (custom && prefs.mergedColor)
    tokens.set("--pr-merged", readableOn(prefs.mergedColor, background, 3));

  // File links and timeline file names share the active theme's file color.
  const fileColor = custom
    ? prefs.fileLinkColor
    : prefs.themeFileLinkColors[variant];
  if (fileColor) tokens.set("--file-accent", fileColor);
  tokens.set("--timeline-accent", "var(--file-accent)");

  return tokens;
}

function quoteFont(font: string, fallback: string) {
  return `${JSON.stringify(font)}, ${fallback}`;
}

/** Mode-independent tokens; BB reads fonts from the `:root, .light` block. */
export function fontTokens(prefs: Preferences): Declarations {
  const fonts: Declarations = new Map();
  if (prefs.appFonts && prefs.font)
    fonts.set(
      "--font-sans",
      quoteFont(prefs.font, '"Inter Variable", Inter, sans-serif'),
    );
  if (prefs.appFonts && prefs.codeFont)
    fonts.set(
      "--font-mono",
      quoteFont(
        prefs.codeFont,
        "ui-monospace, SFMono-Regular, Menlo, monospace",
      ),
    );
  if (prefs.terminalFont)
    fonts.set(
      "--font-terminal",
      quoteFont(prefs.terminalFont, "ui-monospace, Menlo, monospace"),
    );
  return fonts;
}

function block(selector: string, tokens: Declarations) {
  const lines = [...tokens].map(([name, value]) => `  ${name}: ${value};`);
  return `${selector} {\n${lines.join("\n")}\n}`;
}

export function buildThemeCss(sourceCss: string, prefs: Preferences) {
  const source = parsePaletteSource(sourceCss);
  const light = themeVariants[prefs.lightVariant].name;
  const dark = themeVariants[prefs.darkVariant].name;
  const lightTokens = resolveVariantTokens(source, prefs.lightVariant, prefs);
  for (const [name, value] of fontTokens(prefs)) lightTokens.set(name, value);
  return [
    `/* Generated by Picasso: ${light} (light), ${dark} (dark).`,
    `   Change palettes in Picasso → Themes. Edits to this file are overwritten. */`,
    "",
    block(":root, .light", lightTokens),
    "",
    block(".dark", resolveVariantTokens(source, prefs.darkVariant, prefs)),
    "",
    source.rules,
    "",
  ].join("\n");
}
