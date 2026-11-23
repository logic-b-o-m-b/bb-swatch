import { z } from "zod";

export const picassoCodeThemeId = "picasso";
export const legacyPicassoThemeId = "Picasso";

const darkThemes = {
  "pierre-dark": "BB Default",
  "dark-plus": "VS Code Dark+",
  "github-dark": "GitHub Dark",
  "one-dark-pro": "One Dark Pro",
  "catppuccin-mocha": "Catppuccin Mocha",
  monokai: "Monokai",
  dracula: "Dracula",
  "nightfall.json": "Nightfall",
  "xcode-dark.json": "Xcode Dark",
  "ayu-dark": "Ayu Dark",
  "bluloco-dark.json": "Bluloco Dark",
  "tokyo-night": "Tokyo Night",
} as const;

const lightThemes = {
  "pierre-light": "BB Default",
  "light-plus": "VS Code Light+",
  "github-light": "GitHub Light",
  "one-light": "One Light",
  "catppuccin-latte": "Catppuccin Latte",
  "solarized-light": "Solarized Light",
  "xcode-light.json": "Xcode Light",
  "ayu-light": "Ayu Light",
  "bluloco-light.json": "Bluloco Light",
  "tokyo-day.json": "Tokyo Day",
} as const;

export const codeThemes = { dark: darkThemes, light: lightThemes };
export const defaultCodeThemes = {
  dark: "pierre-dark",
  light: "pierre-light",
} as const;
export const codeThemePair = z.object({
  dark: z.enum(Object.keys(darkThemes) as (keyof typeof darkThemes)[]),
  light: z.enum(Object.keys(lightThemes) as (keyof typeof lightThemes)[]),
});
export const codeThemeChange = z.union([
  codeThemePair.pick({ dark: true }).strict(),
  codeThemePair.pick({ light: true }).strict(),
]);
