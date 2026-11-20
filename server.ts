import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { render, PeleError } from "pele";
import {
  mergePreferences,
  preferencesSchema,
  patchSchema,
  themeFileKeys,
  keptThemeSettings,
  type Preferences,
} from "./preferences";

import { codeThemeChange } from "./code-themes";
import { writeCodeTheme } from "./code-theme-files";
import { themeFileLinkDefault, themeVariants } from "./theme-variants";

export const rpcContract = defineRpcContract({
  diagram: {
    input: z.object({ source: z.string().max(20000) }).strict(),
    output: z
      .object({
        svg: z.string().max(2000000),
        width: z.number(),
        height: z.number(),
      })
      .nullable(),
  },
  ensureTheme: { input: z.null(), output: z.null() },
  setCodeTheme: { input: codeThemeChange, output: z.null() },
  get: { input: z.null(), output: preferencesSchema },
  update: { input: patchSchema, output: preferencesSchema },
  reset: { input: z.null(), output: preferencesSchema },
});
export default function plugin(bb: BbPluginApi) {
  let queue: Promise<unknown> = Promise.resolve();
  const readStored = async () =>
    z
      .record(z.string(), z.unknown())
      .parse((await bb.storage.kv.get("preferences")) ?? {});
  const read = async () => {
    const stored = await readStored();
    if (["ring", "orb", "sparkle"].includes(String(stored.loader)))
      stored.loader = "bb";
    if (stored.sidebarLoader === undefined)
      stored.sidebarLoader = stored.loader;
    if (stored.sidebarLoader === "orb" || stored.sidebarLoader === "sparkle")
      stored.sidebarLoader = "bb";
    // Before 0.3 one variant chose both the palette and BB's mode. Keep it as
    // the palette for its own mode; the other mode starts from Picasso's.
    const legacy = preferencesSchema.shape.themeVariant.safeParse(
      stored.themeVariant,
    ).data;
    if (legacy) {
      const key =
        themeVariants[legacy].mode === "Light" ? "lightVariant" : "darkVariant";
      if (stored[key] === undefined) stored[key] = legacy;
    }
    // Retire only the removed features; preserve all remaining preferences.
    const retired = new Set([
      "window",
      "width",
      "iconSet",
      "themeBackgrounds",
      "clampPrompts",
      "deferAssistantReplies", // removed; replies always stream normally
      "gradientIntensity", // briefly global in 0.4.0 development; now per palette
    ]);
    return preferencesSchema.parse(
      Object.fromEntries(
        Object.entries(stored).filter(([key]) => !retired.has(key)),
      ),
    );
  };
  function write(patch: z.infer<typeof patchSchema>, reset = false) {
    const operation = queue.then(async () => {
      let next;
      if (reset) {
        const stored = await readStored();
        const {
          themeVariant,
          lightVariant,
          darkVariant,
          themeAccents,
          themeGradients,
          themeFileLinkColors,
        } = preferencesSchema.shape;
        const variant =
          themeVariant.safeParse(stored.themeVariant).data ??
          themeVariant.parse(undefined);
        const fileLinks =
          themeFileLinkColors.safeParse(stored.themeFileLinkColors).data ?? {};
        next = preferencesSchema.parse({
          themeVariant: variant,
          lightVariant: lightVariant.safeParse(stored.lightVariant).data,
          darkVariant: darkVariant.safeParse(stored.darkVariant).data,
          themeAccents: themeAccents.safeParse(stored.themeAccents).data,
          themeGradients: themeGradients.safeParse(stored.themeGradients).data,
          themeFileLinkColors: fileLinks,
          fileLinkColor: fileLinks[variant] ?? themeFileLinkDefault(variant),
          ...Object.fromEntries(
            keptThemeSettings.map((key) => [
              key,
              preferencesSchema.shape[key].safeParse(stored[key]).data,
            ]),
          ),
        });
      } else {
        next = mergePreferences(await read(), patch);
      }
      await bb.storage.kv.set("preferences", next);
      // The BB theme file carries the palettes, so rewrite it before replying:
      // the dashboard re-applies the theme as soon as the update returns.
      // A failed theme write must not lose the saved preferences; the next
      // palette change or plugin start writes the file again.
      if (themeFileKeys.some((key) => key in patch) || reset)
        await saveCodeTheme(undefined, next).catch((error: unknown) =>
          bb.log.error(
            `Could not write the Picasso BB theme: ${String(error)}`,
          ),
        );
      bb.realtime.publish("changed", {});
      return next;
    });
    queue = operation.catch(() => {});
    return operation;
  }
  let codeThemeQueue: Promise<unknown> = Promise.resolve();
  function saveCodeTheme(
    change?: z.infer<typeof codeThemeChange>,
    prefs?: Preferences,
  ) {
    const operation = codeThemeQueue.then(async () => {
      await writeCodeTheme(
        bb.server.experimental_dataDir,
        change,
        prefs ?? (await read()),
      );
      return null;
    });
    codeThemeQueue = operation.catch(() => {});
    return operation;
  }

  bb.onInstall(async () => {
    await saveCodeTheme();
  });
  // Keep the generated BB theme in step with this version's palette after updates.
  void saveCodeTheme().catch(() => {});
  bb.rpc.register(rpcContract, {
    ensureTheme: () => saveCodeTheme(),
    setCodeTheme: (change) => saveCodeTheme(change),
    diagram: ({ source }) => {
      try {
        const r = render(source, {
          fontFamily: "Helvetica, Arial, sans-serif",
          fontSize: 13,
          responsive: false,
          links: false,
          images: false,
          maxEdges: 500,
          limit: 20000,
          outputLimit: 2000000,
        });
        return {
          svg: r.svg,
          width: Math.ceil(r.width),
          height: Math.ceil(r.height),
        };
      } catch (error) {
        if (error instanceof PeleError) return null;
        throw error;
      }
    },
    get: read,
    update: (patch) => write(patch),
    reset: () => write({}, true),
  });
  bb.cli.register({
    name: "picasso",
    summary: "Inspect or reset chat appearance",
    commands: [
      {
        name: "show",
        summary: "Show saved preferences",
        usage: "bb picasso show",
      },
      {
        name: "reset",
        summary: "Restore plugin defaults",
        usage: "bb picasso reset",
      },
      {
        name: "import",
        summary: "Apply saved preferences from JSON (e.g. output of show)",
        usage: "bb picasso import '<preferences JSON>'",
      },
    ],
    async run(argv) {
      if (argv[0] === "show")
        return { exitCode: 0, stdout: JSON.stringify(await read(), null, 2) };
      if (argv[0] === "reset")
        return {
          exitCode: 0,
          stdout: JSON.stringify(await write({}, true), null, 2),
        };
      if (argv[0] === "import") {
        let parsed: unknown;
        try {
          parsed = JSON.parse(argv.slice(1).join(" "));
        } catch {
          return { exitCode: 1, stderr: "Expected preferences JSON." };
        }
        const patch = patchSchema.safeParse(parsed);
        if (!patch.success) return { exitCode: 1, stderr: patch.error.message };
        return {
          exitCode: 0,
          stdout: JSON.stringify(await write(patch.data), null, 2),
        };
      }
      return {
        exitCode: 0,
        stdout:
          "bb picasso show | reset | import <json>\nOpen Picasso in the sidebar for the live appearance dashboard.",
      };
    },
  });
}
