import { randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import type { z } from "zod";
import { defaults, type Preferences } from "./preferences";
import { buildThemeCss } from "./theme-css";
import {
  codeThemePair,
  defaultCodeThemes,
  swatchCodeThemeId,
  type codeThemeChange,
} from "./code-themes";

// BB builds the backend into dist/server.js. Tests load this module from
// the package root, where both layouts keep the theme assets.
const themesDirectory = new URL(
  new URL(".", import.meta.url).pathname.endsWith("/dist/")
    ? "../themes/"
    : "./themes/",
  import.meta.url,
);

async function replaceFile(path: string, content: string) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, content, { flag: "wx" });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

// BB reads the code pair from a custom theme manifest. The palette CSS is
// generated from the selected light and dark variants (see theme-css.ts).
export async function writeCodeTheme(
  dataDir: string,
  change?: z.infer<typeof codeThemeChange>,
  prefs: Preferences = defaults,
) {
  const themeRoot = join(dataDir, "theme");
  const directory = join(themeRoot, swatchCodeThemeId);
  await mkdir(themeRoot, { recursive: true });
  const manifestPath = join(directory, "theme.json");
  const css = buildThemeCss(
    await readFile(new URL("swatch.css", themesDirectory), "utf8"),
    prefs,
  );
  const readPair = async (path: string) => {
    try {
      const manifest = JSON.parse(await readFile(path, "utf8"));
      return codeThemePair.parse(manifest.codeTheme);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      return undefined;
    }
  };
  const previous =
    (await readPair(manifestPath)) ?? defaultCodeThemes;
  const pair = { ...previous, ...change };
  await mkdir(directory, { recursive: true });
  for (const filename of [pair.dark, pair.light].filter((name) =>
    name.endsWith(".json"),
  )) {
    const theme = await readFile(
      new URL(`code/${filename}`, themesDirectory),
      "utf8",
    );
    await replaceFile(join(directory, filename), theme);
  }
  await replaceFile(join(directory, "theme.css"), css);
  await replaceFile(
    manifestPath,
    JSON.stringify({ codeTheme: pair }, null, 2) + "\n",
  );
}
