export const themeVariants = {
  "devstack-light": {
    name: "Picasso Light",
    mode: "Light",
    accent: "#c806bf",
    backgroundColor: "#f4f4fa",
    panelColor: "#f0f0f8",
    textColor: "#1a1a2e",
    fileLinkColor: "#2569ad",
  },
  "catppuccin-latte": {
    name: "Catppuccin Latte",
    mode: "Light",
    accent: "#8839ef",
    backgroundColor: "#eff1f5",
    panelColor: "#dce0e8",
    textColor: "#4c4f69",
    fileLinkColor: "#6d08e7",
  },
  "ayu-light": {
    name: "Ayu Light",
    mode: "Light",
    accent: "#b75b1e",
    backgroundColor: "#fcfcfc",
    panelColor: "#eff0f1",
    textColor: "#5c6166",
    fileLinkColor: "#127baf",
  },
  "nord-light": {
    name: "Nord Light",
    mode: "Light",
    accent: "#4e6f97",
    backgroundColor: "#eceff4",
    panelColor: "#d8dee9",
    textColor: "#2e3440",
    fileLinkColor: "#297a06",
  },
  "bluloco-light": {
    name: "Bluloco Light",
    mode: "Light",
    accent: "#c1244b",
    backgroundColor: "#f9f9f9",
    panelColor: "#ecedee",
    textColor: "#383a42",
    fileLinkColor: "#7539d9",
  },
  "tokyo-day": {
    name: "Tokyo Day",
    mode: "Light",
    accent: "#2666c0",
    backgroundColor: "#e6e7ed",
    panelColor: "#d6d8df",
    textColor: "#343b59",
    fileLinkColor: "#7638c7",
  },
  "linear-light": {
    name: "Linear Light",
    mode: "Light",
    accent: "#457e2c",
    backgroundColor: "#f4f5f8",
    panelColor: "#eef0f5",
    textColor: "#08090a",
    fileLinkColor: "#110ec4",
  },
  "devstack-dark": {
    name: "Picasso Dark",
    mode: "Dark",
    accent: "#f788f3",
    backgroundColor: "#06060e",
    panelColor: "#111122",
    textColor: "#c3c3c8",
  },
  "catppuccin-mocha": {
    name: "Catppuccin Mocha",
    mode: "Dark",
    accent: "#a664f6",
    backgroundColor: "#1e1e2e",
    panelColor: "#11111b",
    textColor: "#cdd6f4",
  },
  "ayu-dark": {
    name: "Ayu Dark",
    mode: "Dark",
    accent: "#e6b450",
    backgroundColor: "#10141c",
    panelColor: "#0d1017",
    textColor: "#bfbdb6",
  },
  "nord-dark": {
    name: "Nord Dark",
    mode: "Dark",
    accent: "#88c0d0",
    backgroundColor: "#2e3440",
    panelColor: "#212733",
    textColor: "#eceff4",
  },
  "bluloco-dark": {
    name: "Bluloco Dark",
    mode: "Dark",
    accent: "#3993ff",
    backgroundColor: "#282c34",
    panelColor: "#1f222b",
    textColor: "#abb2bf",
  },
  "tokyo-night": {
    name: "Tokyo Night",
    mode: "Dark",
    accent: "#7aa2f7",
    backgroundColor: "#1a1b26",
    panelColor: "#0c0e14",
    textColor: "#c0caf5",
  },
  "linear-dark": {
    name: "Linear Dark",
    mode: "Dark",
    accent: "#82d260",
    backgroundColor: "#08090a",
    panelColor: "#17191c",
    textColor: "#c4c4c4",
  },
} as const;

export type ThemeVariant = keyof typeof themeVariants;

/** Optional per-variant default for custom file link color. */
export function variantFileLinkColor(
  variant: ThemeVariant,
): string | undefined {
  const definition = themeVariants[variant];
  return "fileLinkColor" in definition ? definition.fileLinkColor : undefined;
}

/** File link color a variant starts with when no edit is remembered. */
export const fallbackFileLinkColor = "#80b5e9";
export function themeFileLinkDefault(variant: ThemeVariant) {
  return variantFileLinkColor(variant) ?? fallbackFileLinkColor;
}
