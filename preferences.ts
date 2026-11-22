import { z } from "zod";
import { themeVariants, type ThemeVariant } from "./theme-variants";
const font = z
  .string()
  .max(100)
  .regex(/^[\p{L}\p{N} ,_-]*$/u);
const themeVariantSchema = z.enum(Object.keys(themeVariants) as ThemeVariant[]);
const variantsFor = (mode: "Light" | "Dark") =>
  (Object.keys(themeVariants) as ThemeVariant[]).filter(
    (id) => themeVariants[id].mode === mode,
  );
const lightVariantSchema = z.enum(variantsFor("Light"));
const darkVariantSchema = z.enum(variantsFor("Dark"));
const accentHex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .toLowerCase();

const hex = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .toLowerCase();
const optionalHex = z.union([hex, z.literal("")]).default("");
const intensity = z.number().min(0).max(1);
export const defaultGradientIntensity = 0.85;

export const loaderOptions = [
  "bb",
  "spokes",
  "matrix",
  "snake",
  "orbit-duo",
  "petals",
  "morph",
  "atom",
  "counter-rings",
  "radar",
] as const;
export const sidebarLoaderOptions = loaderOptions;

export const preferencesSchema = z
  .object({
    enabled: z.boolean().default(true),
    // The variant whose accent and custom colors the dashboard edits.
    themeVariant: themeVariantSchema.default("devstack-dark"),
    // The palettes written to the BB theme's light and dark blocks.
    lightVariant: lightVariantSchema.default("devstack-light"),
    darkVariant: darkVariantSchema.default("devstack-dark"),
    themeGradients: z.boolean().default(true),
    // Per palette; a missing entry means 0.85, the palettes' original strength.
    themeGradientIntensity: z
      .partialRecord(themeVariantSchema, intensity)
      .default({}),
    themeAccents: z.partialRecord(themeVariantSchema, accentHex).default({}),
    themeFileLinkColors: z
      .partialRecord(themeVariantSchema, accentHex)
      .default({}),
    diagrams: z.enum(["bb", "pele"]).default("bb"),
    customColors: z.boolean().default(false),
    backgroundColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#20242c"),
    panelColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#292e38"),
    textColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#d8dee9"),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#80b5e9"),
    density: z.enum(["compact", "normal", "spacious"]).default("normal"),
    font: font.default(""),
    codeFont: font.default(""),
    fontSize: z.number().int().min(12).max(22).default(15),
    codeSize: z.number().int().min(10).max(20).default(13),
    lineHeight: z.number().min(1.3).max(2).default(1.65),
    userStyle: z.enum(["bubble", "outlined", "plain"]).default("bubble"),
    imageSize: z
      .enum(["small", "large", "extra-large", "inline"])
      .default("large"),
    imageStacks: z.boolean().default(false),
    stackTrigger: z.enum(["hover", "click"]).default("click"),
    loader: z.enum(loaderOptions).default("morph"),
    sidebarLoader: z.enum(sidebarLoaderOptions).default("matrix"),
    accentScrollToLatestBorder: z.boolean().default(true),
    chatSpinner: z.boolean().default(true),
    sidebarSpinner: z.boolean().default(true),
    loaderSize: z.number().int().min(14).max(24).default(16),
    compactTools: z.boolean().default(true),
    fileLinkStyle: z.enum(["native", "accent", "custom"]).default("accent"),
    fileLinkColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#80b5e9"),
    tableRadius: z.number().int().min(0).max(24).default(8),
    toolStrength: z.number().min(0.35).max(1).default(0.65),
    wrapDiffs: z.boolean().default(false),
    phoneRows: z.boolean().default(true),
    quote: z.enum(["accent", "card", "italic"]).default("accent"),
    table: z
      .enum(["bordered", "striped", "minimal", "grid"])
      .default("bordered"),
    codeBlock: z.enum(["header", "bare", "gutter"]).default("header"),
    inlineCode: z.enum(["filled", "tinted", "outlined"]).default("filled"),
    headings: z.enum(["scale", "rule", "marker"]).default("scale"),
    lists: z.enum(["bullets", "dashes", "timeline"]).default("bullets"),
    callouts: z.enum(["card", "bar", "inline"]).default("card"),
    rule: z.enum(["line", "dashed", "dots"]).default("line"),
    alwaysScrollbar: z.boolean().default(false),
    inactiveScrollbarOpacity: z.number().min(0).max(1).default(0.35),
    activeScrollbarOpacity: z.number().min(0).max(1).default(1),
    // Theme hierarchy. "flat" (default) writes the classic Picasso palette
    // values; "subtle"/"normal" leave BB's own ramp in charge.
    surfaceDepth: z.enum(["flat", "subtle", "strong"]).default("flat"),
    lineStrength: z.enum(["flat", "soft", "normal", "strong"]).default("flat"),
    sidebarSurface: z.enum(["auto", "canvas", "panel"]).default("auto"),
    appFonts: z.boolean().default(false),
    terminalFont: font.default(""),
    // Optional custom-color overrides; "" means derived from the palette.
    sidebarColor: optionalHex,
    raisedColor: optionalHex,
    lineColor: optionalHex,
    successColor: optionalHex,
    warningColor: optionalHex,
    dangerColor: optionalHex,
    mergedColor: optionalHex,
  })
  .strict();
// Defaults belong on complete records only: omitted patch fields must stay omitted.
const patchShape = Object.fromEntries(
  Object.entries(preferencesSchema.shape).map(([key, schema]) => [
    key,
    schema.removeDefault().optional(),
  ]),
) as {
  [K in keyof typeof preferencesSchema.shape]: z.ZodOptional<
    ReturnType<(typeof preferencesSchema.shape)[K]["removeDefault"]>
  >;
};
export const patchSchema = z
  .object({
    ...patchShape,
    themeAccents: z
      .partialRecord(themeVariantSchema, accentHex.nullable())
      .optional(),
    themeFileLinkColors: z
      .partialRecord(themeVariantSchema, accentHex.nullable())
      .optional(),
    themeGradientIntensity: z
      .partialRecord(themeVariantSchema, intensity.nullable())
      .optional(),
  })
  .strict();
/** Theme-level settings that "Restore defaults" keeps, besides palettes and accents. */
export const keptThemeSettings = [
  "themeGradientIntensity",
  "surfaceDepth",
  "lineStrength",
  "sidebarSurface",
] as const satisfies readonly (keyof Preferences)[];

/** Preferences written into the generated BB theme file. */
export const themeFileKeys = [
  "themeVariant",
  "themeGradientIntensity",
  "lightVariant",
  "darkVariant",
  "themeAccents",
  "customColors",
  "backgroundColor",
  "panelColor",
  "textColor",
  "accentColor",
  "surfaceDepth",
  "lineStrength",
  "sidebarSurface",
  "themeFileLinkColors",
  "fileLinkColor",
  "appFonts",
  "font",
  "codeFont",
  "terminalFont",
  "sidebarColor",
  "raisedColor",
  "lineColor",
  "successColor",
  "warningColor",
  "dangerColor",
  "mergedColor",
] as const satisfies readonly (keyof Preferences)[];
export type PreferencesPatch = z.infer<typeof patchSchema>;
export type Preferences = z.infer<typeof preferencesSchema>;
export const defaults = preferencesSchema.parse({});

const recordKeys = [
  "themeAccents",
  "themeFileLinkColors",
  "themeGradientIntensity",
] as const satisfies readonly (keyof PreferencesPatch)[];

/** Equivalent to applying a and then b, including explicit record deletions. */
export function composePatches(
  a: PreferencesPatch | null,
  b: PreferencesPatch,
): PreferencesPatch {
  const next = { ...a, ...b };
  for (const key of recordKeys)
    if (a?.[key] || b[key]) next[key] = { ...a?.[key], ...b[key] } as never;
  return next;
}

/** Remove only fields/variants superseded by a later successful write. */
export function withoutConfirmed(
  unsaved: PreferencesPatch | null,
  confirmed: PreferencesPatch,
): PreferencesPatch | null {
  if (!unsaved) return null;
  const next: Record<string, unknown> = { ...unsaved };
  for (const key of Object.keys(confirmed) as (keyof PreferencesPatch)[]) {
    if (!(recordKeys as readonly string[]).includes(key)) {
      delete next[key];
      continue;
    }
    const rest: Record<string, unknown> = { ...(unsaved[key] as object) };
    for (const variant of Object.keys(confirmed[key] ?? {}))
      delete rest[variant];
    if (Object.keys(rest).length) next[key] = rest;
    else delete next[key];
  }
  return Object.keys(next).length ? (next as PreferencesPatch) : null;
}

export function mergePreferences(
  current: Preferences,
  patch: PreferencesPatch,
) {
  const mergeRecord = <T>(
    base: Partial<Record<ThemeVariant, T>>,
    changes: Partial<Record<ThemeVariant, T | null>> = {},
  ) => {
    const next = { ...base };
    for (const variant of Object.keys(changes) as ThemeVariant[]) {
      const color = changes[variant];
      if (color === null) delete next[variant];
      else if (color !== undefined) next[variant] = color;
    }
    return next;
  };
  return preferencesSchema.parse({
    ...current,
    ...patch,
    themeAccents: mergeRecord(current.themeAccents, patch.themeAccents),
    themeFileLinkColors: mergeRecord(
      current.themeFileLinkColors,
      patch.themeFileLinkColors,
    ),
    themeGradientIntensity: mergeRecord(
      current.themeGradientIntensity,
      patch.themeGradientIntensity,
    ),
  });
}
export function contrastRatio(a: string, b: string) {
  const luminance = (hex: string) => {
    const c = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  };
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
