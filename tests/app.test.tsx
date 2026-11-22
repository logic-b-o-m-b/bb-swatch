// @vitest-environment jsdom
import { act } from "react";
import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadPluginApp,
  renderSlot,
  type CapturedPluginApp,
  type RenderedSlot,
  type RenderSlotOptions,
} from "@get-bb/plugin-sdk/testing/app";
import {
  defaults,
  mergePreferences,
  patchSchema,
  type Preferences,
  type PreferencesPatch,
} from "../preferences";
import type {
  PluginCommandContext,
  PluginCommandRegistration,
} from "@get-bb/plugin-sdk/app";

let app: CapturedPluginApp;
let commands: PluginCommandRegistration[];
let slot: RenderedSlot | undefined;
let stored: Preferences;
let fail: boolean;
let update: ReturnType<
  typeof vi.fn<(patch: PreferencesPatch) => Promise<Preferences>>
>;
const theme = {
  themeId: "picasso",
  customCss: null,
  faviconColor: "default" as const,
  resolvedCodeTheme: { dark: "", light: "", files: {} },
};
beforeEach(async () => {
  vi.resetModules();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  commands = [];
  const { default: definition } = await import("../app");
  // SDK 0.6.157 captures slots, but not commands; intercept that registration
  // while keeping the real harness for every hook and slot.
  app = await loadPluginApp({
    __bbPluginApp: true,
    setup: (builder) =>
      definition.setup({
        ...builder,
        commands: {
          register: (command) => {
            commands.push(command);
          },
        },
      }),
  });
  stored = structuredClone(defaults);
  fail = false;
  update = vi.fn(async (patch: PreferencesPatch) => {
    if (fail) throw new Error("offline");
    stored = mergePreferences(stored, patch);
    return stored;
  });
});
afterEach(() => {
  slot?.lifecycle.unmount();
  slot = undefined;
  document.body.innerHTML = "";
  window.localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function mount(options: RenderSlotOptions = {}) {
  const Service = app.appOverlays[0].component;
  const Dashboard = app.navPanels[0].component;
  slot = renderSlot(
    {
      component: () => (
        <>
          <Service />
          <Dashboard subPath="" />
        </>
      ),
    },
    {},
    {
      rpc: {
        get: () => stored,
        update: (patch) => update(patchSchema.parse(patch)),
        ensureTheme: () => null,
      },
      sdk: {
        theme: { get: async () => theme, set: async () => theme },
        subscribe: () => () => {},
      },
      ...options,
    },
  );
  await act(async () => {});
  return slot;
}
function surface() {
  return document.querySelector<HTMLButtonElement>(
    '[aria-label="Surfaces"] button:last-child',
  )!;
}
async function click(node: HTMLElement) {
  await act(async () => node.click());
}
async function retry() {
  await click(
    document.querySelector<HTMLButtonElement>('[role="alert"] button')!,
  );
}
async function typography() {
  await click(
    [...document.querySelectorAll<HTMLButtonElement>("nav button")].find((b) =>
      b.textContent?.endsWith("Typography"),
    )!,
  );
}
function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function updates() {
  return slot!.inspection.rpcCalls.filter((call) => call.method === "update");
}
function gets() {
  return slot!.inspection.rpcCalls.filter((call) => call.method === "get")
    .length;
}

describe("preference saving", () => {
  it("retries all failed theme fields and clears the error only after success", async () => {
    await mount();
    fail = true;
    await click(surface());
    expect(surface().getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('[role="alert"]')).not.toBeNull();
    await retry(); // A repeated failure is idempotent.
    fail = false;
    await retry();
    expect(stored.surfaceDepth).toBe("strong");
    expect(update.mock.calls.map(([patch]) => patch)).toEqual(
      Array(3).fill({ surfaceDepth: "strong" }),
    );
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });
  it("preserves explicit accent deletion through the general Retry button", async () => {
    stored = mergePreferences(stored, {
      customColors: true,
      accentColor: "#ff0000",
      themeAccents: { "devstack-dark": "#ff0000" },
    });
    await mount();
    fail = true;
    await click(
      [...document.querySelectorAll<HTMLButtonElement>("button")].find(
        (b) => b.textContent === "Reset to theme default",
      )!,
    );
    await typography();
    fail = false;
    await retry();
    expect(update.mock.lastCall?.[0].themeAccents).toEqual({
      "devstack-dark": null,
    });
    expect(stored.themeAccents["devstack-dark"]).toBeUndefined();
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });
  it("keeps a failed edit and error across unrelated successful saves and reads", async () => {
    await mount();
    fail = true;
    await click(surface());
    fail = false;
    await act(async () => {
      await commands
        .find((c) => c.id === "toggle")!
        .run({} as PluginCommandContext);
    });
    expect(document.querySelector('[role="alert"]')).not.toBeNull();
    expect(surface().getAttribute("aria-pressed")).toBe("true");
    await slot!.behavior.emitRealtime("changed", {});
    expect(surface().getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('[role="alert"]')).not.toBeNull();
    await retry();
    expect(update.mock.lastCall?.[0]).toEqual({ surfaceDepth: "strong" });
    expect(stored.enabled).toBe(false);
  });
  it("drops failed fields superseded by a later successful write", async () => {
    await mount();
    fail = true;
    await click(surface());
    fail = false;
    await click(
      document.querySelector<HTMLButtonElement>(
        '[aria-label="Surfaces"] button:first-child',
      )!,
    );
    expect(stored.surfaceDepth).toBe("flat");
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });
  it("coalesces a drag behind one request, keeping intermediate nulls and the final value", async () => {
    await mount();
    const gate = deferred();
    update.mockImplementationOnce(async (patch) => {
      await gate.promise;
      return (stored = mergePreferences(stored, patch));
    });
    await click(surface());
    const intensity = document.querySelector<HTMLInputElement>(
      '[aria-label="Gradient intensity"]',
    )!;
    await act(async () => {
      fireEvent.change(intensity, { target: { value: "0.4" } });
      fireEvent.change(intensity, { target: { value: "0.85" } });
    });
    await typography();
    const size = document.querySelector<HTMLInputElement>(
      '[aria-label="Text size"]',
    )!;
    await act(async () => {
      for (let i = 0; i < 20; i++)
        fireEvent.change(size, { target: { value: String(12 + (i % 11)) } });
    });
    expect(updates()).toHaveLength(1);
    const before = gets();
    await slot!.behavior.setRealtimeConnectionState("reconnecting");
    await slot!.behavior.setRealtimeConnectionState("connected");
    expect(gets()).toBe(before);
    expect(size.value).toBe("20");
    await act(async () => {
      gate.resolve();
    });
    expect(updates()).toHaveLength(2);
    expect(update.mock.lastCall?.[0]).toEqual({
      themeGradientIntensity: { "devstack-dark": null },
      fontSize: 20,
    });
    expect(stored.fontSize).toBe(20);
  });
  it("waits for newer writes before retrying so old failed values cannot return", async () => {
    await mount();
    fail = true;
    await click(surface());
    fail = false;
    const gate = deferred();
    update.mockImplementationOnce(async (patch) => {
      await gate.promise;
      return (stored = mergePreferences(stored, patch));
    });
    await click(
      document.querySelector<HTMLButtonElement>(
        '[aria-label="Surfaces"] button:first-child',
      )!,
    );
    await retry();
    await act(async () => {
      gate.resolve();
    });
    expect(updates()).toHaveLength(2);
    expect(stored.surfaceDepth).toBe("flat");
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });
  it("retries missing fields before activating an inactive theme", async () => {
    await mount({
      sdk: {
        theme: {
          get: async () => ({ ...theme, themeId: "default" }),
          set: async () => theme,
        },
        subscribe: () => () => {},
      },
    });
    fail = true;
    await act(async () => {
      await commands
        .find((c) => c.id === "toggle")!
        .run({} as PluginCommandContext);
    });
    fail = false;
    await retry();
    expect(stored.enabled).toBe(false);
    expect(
      slot!.inspection.sdkCalls.some((call) => call.method === "theme.set"),
    ).toBe(true);
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });
  it("does not let an initial read overwrite a queued optimistic edit", async () => {
    const gate = deferred();
    const initial = structuredClone(stored);
    await mount({
      rpc: {
        get: async () => {
          await gate.promise;
          return initial;
        },
        update: (patch) => update(patchSchema.parse(patch)),
        ensureTheme: () => null,
      },
    });
    await act(async () => {
      const pending = commands
        .find((c) => c.id === "toggle")!
        .run({} as PluginCommandContext);
      const refresh = slot!.behavior.emitRealtime("changed", {});
      gate.resolve();
      await pending;
      await refresh;
    });
    expect(stored.enabled).toBe(false);
    expect(surface().disabled).toBe(false);
    expect(gets()).toBe(1);
  });
});

it("refreshes preferences after reconnect without losing failed local edits", async () => {
  await mount({ realtimeConnectionState: "reconnecting" });
  const before = gets();
  stored = mergePreferences(stored, { surfaceDepth: "strong" });
  await slot!.behavior.setRealtimeConnectionState("connected");
  expect(gets()).toBe(before + 1);
  expect(surface().getAttribute("aria-pressed")).toBe("true");
});
it("retries a failed reconnect read without inventing a preference write", async () => {
  let readFails = false;
  await mount({
    rpc: {
      get: () => {
        if (readFails) throw new Error("offline");
        return stored;
      },
      update: (patch) => update(patchSchema.parse(patch)),
      ensureTheme: () => null,
    },
  });
  readFails = true;
  await slot!.behavior.setRealtimeConnectionState("reconnecting");
  await slot!.behavior.setRealtimeConnectionState("connected");
  expect(document.querySelector('[role="alert"]')).not.toBeNull();
  readFails = false;
  stored = mergePreferences(stored, { surfaceDepth: "strong" });
  await retry();
  expect(surface().getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(updates()).toHaveLength(0);
});
it("restores the active palette's BB mode without an RPC write", async () => {
  await mount();
  window.localStorage.setItem("bb.theme", "light");
  await click(
    document.querySelector<HTMLButtonElement>(
      '.cp-themes button[aria-current="true"]',
    )!,
  );
  expect(window.localStorage.getItem("bb.theme")).toBe("dark");
  expect(updates()).toHaveLength(0);
});

it.each(["context", "focus", "activeElement"])(
  "navigates only the intended split pane using %s",
  async (mode) => {
    await mount({
      sidebarSplitLayout:
        mode === "context"
          ? {
              panes: [
                {
                  paneId: "pane-first",
                  threadId: "first",
                  isFocused: true,
                  rect: { x: 0, y: 0, width: 0.5, height: 1 },
                },
                {
                  paneId: "pane-second",
                  threadId: "second",
                  isFocused: false,
                  rect: { x: 0.5, y: 0, width: 0.5, height: 1 },
                },
              ],
            }
          : undefined,
    });
    const fixture = document.createElement("div");
    document.body.append(fixture);
    fixture.innerHTML = ["first", "second"]
      .map(
        (id) =>
          `<section data-split-pane-id="pane-${id}" data-focused="${mode === "focus" ? id === "second" : id === "first"}"><div data-thread-window><input><div class="thread-scrollbar"><div data-timeline-row-list><div id="${id}" data-message-column><div class="ml-auto">Prompt</div></div></div></div></div></section>`,
      )
      .join("");
    const prompts = [
      ...fixture.querySelectorAll<HTMLElement>("[data-message-column]"),
    ];
    for (const node of prompts) {
      node.getBoundingClientRect = () => ({ top: 200, height: 50 }) as DOMRect;
      node.scrollIntoView = vi.fn();
    }
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    if (mode === "activeElement") fixture.querySelectorAll("input")[1].focus();
    await commands
      .find((c) => c.id === "next-prompt")!
      .run({ threadId: "second" } as PluginCommandContext);
    expect(prompts[0].scrollIntoView).not.toHaveBeenCalled();
    expect(prompts[1].scrollIntoView).toHaveBeenCalledOnce();
  },
);
