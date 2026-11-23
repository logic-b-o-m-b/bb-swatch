import * as themeFiles from "../code-theme-files";
import { describe, it, expect, vi } from "vitest";
import { createFakePluginHost } from "@get-bb/plugin-sdk/testing";
import plugin from "../server";
import { defaults } from "../preferences";
describe("preferences", () => {
  it("retires the step accent without losing other saved settings", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    try {
      await bb.storage.kv.set("preferences", {
        stepAccent: "custom",
        stepAccentColor: "#ff0000",
        fontSize: 18,
      });
      plugin(bb);
      const prefs = await harness.behavior.callRpc("get", null);
      expect(prefs).toMatchObject({ fontSize: 18 });
      expect(prefs).not.toHaveProperty("stepAccent");
      expect(prefs).not.toHaveProperty("stepAccentColor");
    } finally {
      await harness.lifecycle.dispose();
    }
  });

  it.each(["orb", "sparkle"])(
    "migrates retired sidebar %s without losing preferences",
    async (sidebarLoader) => {
      const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
      try {
        await bb.storage.kv.set("preferences", {
          sidebarLoader,
          loader: "matrix",
          fontSize: 18,
        });
        plugin(bb);
        expect(await harness.behavior.callRpc("get", null)).toMatchObject({
          sidebarLoader: "bb",
          loader: "matrix",
          fontSize: 18,
        });
        await harness.behavior.callRpc("update", { sidebarLoader: "petals" });
        const next = await harness.lifecycle.reload(plugin);
        expect(await next.harness.behavior.callRpc("get", null)).toMatchObject({
          sidebarLoader: "petals",
          loader: "matrix",
          fontSize: 18,
        });
      } finally {
        await harness.lifecycle.dispose();
      }
    },
  );

  it.each(["orb", "sparkle"])(
    "migrates retired chat %s and preserves the sidebar choice",
    async (loader) => {
      const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
      try {
        await bb.storage.kv.set("preferences", {
          loader,
          sidebarLoader: "petals",
          fontSize: 18,
        });
        plugin(bb);
        expect(await harness.behavior.callRpc("get", null)).toMatchObject({
          loader: "bb",
          sidebarLoader: "petals",
          fontSize: 18,
        });
      } finally {
        await harness.lifecycle.dispose();
      }
    },
  );

  it("uses the saved loader for existing sidebars and allows an independent choice", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    try {
      await bb.storage.kv.set("preferences", { loader: "matrix" });
      plugin(bb);
      expect(await harness.behavior.callRpc("get", null)).toMatchObject({
        loader: "matrix",
        sidebarLoader: "matrix",
      });
      await harness.behavior.callRpc("update", { loader: "atom" });
      expect(await harness.behavior.callRpc("get", null)).toMatchObject({
        loader: "atom",
        sidebarLoader: "matrix",
      });
      await harness.behavior.callRpc("update", { sidebarLoader: "snake" });
      expect(await harness.behavior.callRpc("get", null)).toMatchObject({
        loader: "atom",
        sidebarLoader: "snake",
      });
    } finally {
      await harness.lifecycle.dispose();
    }
  });

  it("resets the file link color to the theme variant default", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    try {
      await bb.storage.kv.set("preferences", {
        themeVariant: "nord-light",
        fileLinkColor: "#123456",
      });
      plugin(bb);
      expect(await harness.behavior.callRpc("reset", null)).toMatchObject({
        themeVariant: "nord-light",
        fileLinkColor: "#3a6d9a",
      });
      await harness.behavior.callRpc("update", { themeVariant: "ayu-dark" });
      expect(await harness.behavior.callRpc("reset", null)).toMatchObject({
        fileLinkColor: defaults.fileLinkColor,
      });
    } finally {
      await harness.lifecycle.dispose();
    }
  });

  it("validates boundaries, merges concurrent edits, and persists through reload", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    try {
      await bb.storage.kv.set("preferences", {
        window: "floating",
        width: "wide",
        iconSet: "untitled",
        clampPrompts: true,
        deferAssistantReplies: true,
        loader: "ring",
        fontSize: 17,
      });
      await plugin(bb);
      expect(await harness.behavior.callRpc("get", null)).toEqual({
        ...defaults,
        loader: "bb",
        sidebarLoader: "bb",
        fontSize: 17,
      });
      await expect(
        harness.behavior.callRpc("update", { inactiveScrollbarOpacity: -1 }),
      ).rejects.toThrow();
      await expect(
        harness.behavior.callRpc("update", { activeScrollbarOpacity: 1.1 }),
      ).rejects.toThrow();
      await expect(
        harness.behavior.callRpc("update", { tableRadius: 25 }),
      ).rejects.toThrow();
      await expect(
        harness.behavior.callRpc("update", {
          fileLinkColor: "red; color:blue",
        }),
      ).rejects.toThrow();
      await expect(
        harness.behavior.callRpc("update", { loader: "ring" }),
      ).rejects.toThrow();
      await expect(
        harness.behavior.callRpc("update", { unknown: true }),
      ).rejects.toThrow();
      await Promise.all([
        harness.behavior.callRpc("update", { alwaysScrollbar: true }),
        harness.behavior.callRpc("update", { chatSpinner: false }),
        harness.behavior.callRpc("update", { sidebarSpinner: true }),
        harness.behavior.callRpc("update", { inactiveScrollbarOpacity: 0.6 }),
        harness.behavior.callRpc("update", { activeScrollbarOpacity: 0.8 }),
        harness.behavior.callRpc("update", {
          tableRadius: 16,
          fileLinkStyle: "custom",
          fileLinkColor: "#45aabb",
        }),
      ]);
      const next = await harness.lifecycle.reload(plugin);
      expect(await next.harness.behavior.callRpc("get", null)).toMatchObject({
        alwaysScrollbar: true,
        chatSpinner: false,
        sidebarSpinner: true,
        fontSize: 17,
        inactiveScrollbarOpacity: 0.6,
        activeScrollbarOpacity: 0.8,
        tableRadius: 16,
        fileLinkStyle: "custom",
        fileLinkColor: "#45aabb",
      });
      await next.harness.behavior.callRpc("reset", null);
      expect(await next.harness.behavior.callRpc("get", null)).toEqual(
        defaults,
      );
      await next.harness.lifecycle.dispose();
    } finally {
      await harness.lifecycle.dispose();
    }
  });
  it("ignores retired backgrounds and saves or resets accents independently per variant", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    try {
      await bb.storage.kv.set("preferences", {
        themeVariant: "tokyo-day",
        themeBackgrounds: { "tokyo-day": { pattern: "stars" } },
      });
      plugin(bb);
      expect(await harness.behavior.callRpc("get", null)).toEqual({
        ...defaults,
        themeVariant: "tokyo-day",
        // A pre-0.3 variant becomes the palette for its own mode.
        lightVariant: "tokyo-day",
      });
      await Promise.all([
        harness.behavior.callRpc("update", {
          themeAccents: { "tokyo-day": "#18AB45" },
        }),
        harness.behavior.callRpc("update", {
          themeAccents: { "devstack-dark": "#ff0000" },
          themeGradients: false,
        }),
      ]);
      await expect(
        harness.behavior.callRpc("update", {
          themeAccents: { "tokyo-day": "red; color:blue" },
        }),
      ).rejects.toThrow();
      expect(await harness.behavior.callRpc("reset", null)).toMatchObject({
        themeVariant: "tokyo-day",
        themeGradients: false,
        themeAccents: {
          "tokyo-day": "#18ab45",
          "devstack-dark": "#ff0000",
        },
      });
      expect(
        await harness.behavior.callRpc("update", {
          themeAccents: { "tokyo-day": null },
        }),
      ).toMatchObject({ themeAccents: { "devstack-dark": "#ff0000" } });
      expect(
        (await harness.behavior.callRpc("get", null)) as Record<
          string,
          unknown
        >,
      ).toHaveProperty("themeAccents", { "devstack-dark": "#ff0000" });
    } finally {
      await harness.lifecycle.dispose();
    }
  });

  it("renders bounded diagrams and falls back for invalid input", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    try {
      plugin(bb);
      const diagram = (await harness.behavior.callRpc("diagram", {
        source: "flowchart LR\nA[Prompt] --> B[Answer]",
      })) as { svg: string; width: number; height: number };
      expect(diagram.svg).toContain("<svg");
      expect(diagram.width).toBeGreaterThan(0);
      expect(
        await harness.behavior.callRpc("diagram", { source: "not a diagram" }),
      ).toBeNull();
      await expect(
        harness.behavior.callRpc("diagram", { source: "x".repeat(20001) }),
      ).rejects.toThrow();
    } finally {
      await harness.lifecycle.dispose();
    }
  });
});

describe("theme file writes", () => {
  it("skips unchanged values but writes changed palettes and explicit resets", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    const write = vi.spyOn(themeFiles, "writeCodeTheme");
    try {
      plugin(bb);
      await harness.behavior.callRpc("ensureTheme", null);
      write.mockClear();
      await harness.behavior.callRpc("update", {
        surfaceDepth: "flat",
        themeAccents: {},
        fontSize: 18,
      });
      expect(write).not.toHaveBeenCalled();
      await harness.behavior.callRpc("update", { surfaceDepth: "strong" });
      expect(write).toHaveBeenCalledTimes(1);
      await harness.behavior.callRpc("update", { surfaceDepth: "strong" });
      expect(write).toHaveBeenCalledTimes(1);
      await harness.behavior.callRpc("reset", null);
      expect(write).toHaveBeenCalledTimes(2);
    } finally {
      await harness.lifecycle.dispose();
      write.mockRestore();
    }
  });
  it("retries a failed file write even when preferences have not changed", async () => {
    const { bb, harness } = createFakePluginHost({ pluginId: "picasso" });
    const write = vi.spyOn(themeFiles, "writeCodeTheme");
    try {
      plugin(bb);
      await harness.behavior.callRpc("ensureTheme", null);
      write.mockClear();
      write.mockRejectedValueOnce(new Error("disk unavailable"));
      const patch = { surfaceDepth: "strong" };
      expect(await harness.behavior.callRpc("update", patch)).toMatchObject(
        patch,
      );
      await harness.behavior.callRpc("update", patch);
      expect(write).toHaveBeenCalledTimes(2);
      await harness.behavior.callRpc("update", patch);
      expect(write).toHaveBeenCalledTimes(2);
    } finally {
      await harness.lifecycle.dispose();
      write.mockRestore();
    }
  });
});
