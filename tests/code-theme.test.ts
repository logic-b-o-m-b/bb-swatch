import { chatCodeThemeCss } from "../chat-code-theme";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { writeCodeTheme } from "../code-theme-files";
import { buildThemeCss } from "../theme-css";
import {
  codeThemeChange,
  codeThemes,
  picassoCodeThemeId,
} from "../code-themes";
import { defaults } from "../preferences";
import { chatCss } from "../styles";

it("writes both native code theme modes independently and restores BB Default", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "picasso-code-theme-test-"));
  const themeDir = join(dataDir, "theme", picassoCodeThemeId);
  const readTheme = async () =>
    JSON.parse(await readFile(join(themeDir, "theme.json"), "utf8")).codeTheme;
  try {
    await writeCodeTheme(dataDir, { dark: "dracula" });
    expect(await readTheme()).toEqual({
      dark: "dracula",
      light: "pierre-light",
    });

    await writeCodeTheme(dataDir, { light: "github-light" });
    expect(await readTheme()).toEqual({
      dark: "dracula",
      light: "github-light",
    });

    await writeCodeTheme(dataDir, { dark: "pierre-dark" });
    expect(await readTheme()).toEqual({
      dark: "pierre-dark",
      light: "github-light",
    });
    expect(await readFile(join(themeDir, "theme.css"), "utf8")).toBe(
      buildThemeCss(
        await readFile(
          new URL("../themes/picasso.css", import.meta.url),
          "utf8",
        ),
        defaults,
      ),
    );
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

it("migrates the saved code pair to the single Picasso theme", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "picasso-rename-"));
  try {
    const oldDir = join(dataDir, "theme", "picasso-code-theme");
    const newDir = join(dataDir, "theme", "picasso");
    await mkdir(oldDir, { recursive: true });
    const codeTheme = { dark: "catppuccin-mocha", light: "xcode-light.json" };
    await writeFile(join(oldDir, "theme.json"), JSON.stringify({ codeTheme }));

    await writeCodeTheme(dataDir);
    expect(
      JSON.parse(await readFile(join(newDir, "theme.json"), "utf8")),
    ).toEqual({ codeTheme });
    expect(
      JSON.parse(await readFile(join(newDir, "xcode-light.json"), "utf8"))
        .displayName,
    ).toBe("Xcode Light");

    await writeCodeTheme(dataDir, { dark: "monokai" });
    await writeCodeTheme(dataDir);
    expect(
      JSON.parse(await readFile(join(newDir, "theme.json"), "utf8")).codeTheme,
    ).toEqual({
      dark: "monokai",
      light: "xcode-light.json",
    });
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

it("migrates the uppercase theme directory without losing its saved code pair", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "picasso-lowercase-"));
  try {
    const themeRoot = join(dataDir, "theme");
    const legacy = join(themeRoot, "Picasso");
    await mkdir(legacy, { recursive: true });
    const codeTheme = { dark: "nightfall.json", light: "xcode-light.json" };
    await writeFile(join(legacy, "theme.json"), JSON.stringify({ codeTheme }));
    await writeFile(join(legacy, "keep.txt"), "existing theme file");
    await writeCodeTheme(dataDir);
    expect(await readdir(themeRoot)).toEqual(["picasso"]);
    const current = join(themeRoot, "picasso");
    expect(
      JSON.parse(await readFile(join(current, "theme.json"), "utf8")),
    ).toEqual({ codeTheme });
    expect(await readFile(join(current, "keep.txt"), "utf8")).toBe(
      "existing theme file",
    );
    await writeCodeTheme(dataDir);
    expect(
      JSON.parse(await readFile(join(current, "theme.json"), "utf8")),
    ).toEqual({ codeTheme });
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

it("installs the selected custom palettes beside the native manifest", async () => {
  const dataDir = await mkdtemp(join(tmpdir(), "picasso-custom-palettes-"));
  const themeDir = join(dataDir, "theme", picassoCodeThemeId);
  const readJson = async (name: string) =>
    JSON.parse(await readFile(join(themeDir, name), "utf8"));
  try {
    await writeCodeTheme(dataDir, { dark: "nightfall.json" });
    await writeCodeTheme(dataDir, { light: "xcode-light.json" });
    expect(await readJson("theme.json")).toEqual({
      codeTheme: { dark: "nightfall.json", light: "xcode-light.json" },
    });
    expect(await readJson("nightfall.json")).toMatchObject({
      displayName: "Nightfall",
      type: "dark",
      tokenColors: expect.arrayContaining([
        {
          scope: expect.arrayContaining(["keyword"]),
          settings: { foreground: "#B877DB" },
        },
      ]),
    });
    await writeCodeTheme(dataDir, { dark: "xcode-dark.json" });
    expect(await readJson("theme.json")).toEqual({
      codeTheme: { dark: "xcode-dark.json", light: "xcode-light.json" },
    });
    expect(await readJson("xcode-dark.json")).toMatchObject({
      displayName: "Xcode Dark",
      type: "dark",
    });
    expect(await readJson("xcode-light.json")).toMatchObject({
      displayName: "Xcode Light",
      type: "light",
    });
    expect(codeThemeChange.safeParse({ light: "nightfall.json" }).success).toBe(
      false,
    );
  } finally {
    await rm(dataDir, { recursive: true, force: true });
  }
});

it("rejects unsupported and opposite-mode theme names", () => {
  expect(codeThemeChange.safeParse({ dark: "github-light" }).success).toBe(
    false,
  );
  expect(codeThemeChange.safeParse({ light: "custom.css" }).success).toBe(
    false,
  );
});

it("slows the original Matrix pulse in the sidebar only", () => {
  const css = chatCss({ ...defaults, sidebarLoader: "matrix" });
  expect(css).toMatch(
    /\.cp-sidebar-spinner\{[^{}]*width:16px[^{}]*background:radial-gradient[^{}]*animation:cp-pulse 1s infinite\}/,
  );
  expect(css).toContain(".cp-sidebar-spinner{animation-duration:1.5s}");
  expect(css).not.toContain(".cp-loader{animation-duration:1.5s}");
});

it("uses code token colors without changing the Markdown background", () => {
  const theme = {
    name: "dracula",
    type: "dark" as const,
    fg: "#F8F8F2",
    bg: "#282A36",
    colors: {},
    tokenColors: [
      {
        scope: "comment, punctuation.definition.comment",
        settings: { foreground: "#6272A4" },
      },
      {
        scope: ["keyword.control", "storage"],
        settings: { foreground: "#FF79C6" },
      },
    ],
  };
  const css = chatCodeThemeCss(theme);
  expect(css).toContain("--sh-comment:#6272A4");
  expect(css).toContain("--sh-keyword:#FF79C6");
  expect(css).not.toContain("background");
  expect(chatCodeThemeCss({ ...theme, name: "pierre-dark" })).toBe("");
  expect(chatCodeThemeCss({ ...theme, name: "pierre-light" })).toBe("");
});

it("ships every packaged code theme with its mode and name", async () => {
  for (const mode of ["dark", "light"] as const) {
    for (const [file, label] of Object.entries(codeThemes[mode])) {
      if (!file.endsWith(".json")) continue;
      const theme = JSON.parse(
        await readFile(
          new URL(`../themes/code/${file}`, import.meta.url),
          "utf8",
        ),
      );
      expect(theme).toMatchObject({ displayName: label, type: mode });
      expect(theme.tokenColors.length).toBeGreaterThan(0);
    }
  }
});
