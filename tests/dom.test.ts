// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountAppearance, readThemeColors } from "../dom";
import { defaults, preferencesSchema } from "../preferences";
import { chatCss } from "../styles";
import { syncBbMode } from "../sync-bb-mode";
let cleanup: (() => void) | undefined;
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  document.body.innerHTML = "";
});
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
function viewport() {
  document.body.innerHTML =
    '<div class="thread-scrollbar" id="chat"><div><div data-timeline-row-list="top-level"></div></div></div>';
  const node = document.querySelector<HTMLElement>("#chat")!;
  Object.defineProperties(node, {
    scrollHeight: { value: 2000 },
    clientHeight: { value: 500 },
  });
  node.getBoundingClientRect = () => ({
    top: 100,
    right: 700,
    width: 600,
    height: 500,
    left: 100,
    bottom: 600,
    x: 100,
    y: 100,
    toJSON() {},
  });
  return node;
}
it("signals BB when Picasso switches between dark and light", () => {
  const storage = window.localStorage;
  const observed: Array<string | null> = [];
  const onStorage = (event: StorageEvent) => {
    if (event.key === "bb.theme" && event.storageArea === storage)
      observed.push(event.newValue);
  };
  storage.setItem("bb.theme", "system");
  window.addEventListener("storage", onStorage);
  try {
    syncBbMode("light");
    expect(storage.getItem("bb.theme")).toBe("light");
    syncBbMode("light");
    syncBbMode("dark");
    expect(storage.getItem("bb.theme")).toBe("dark");
    expect(observed).toEqual(["light", "dark"]);
  } finally {
    window.removeEventListener("storage", onStorage);
    storage.removeItem("bb.theme");
  }
});
describe("appearance lifecycle", () => {
  it("does not activate the scrollbar when interacting with the chat viewport", () => {
    const node = viewport();
    const appearance = mountAppearance({ ...defaults, alwaysScrollbar: true });
    cleanup = appearance.dispose;
    const rail = document.querySelector(".cp-scroll-rail")!;
    for (const event of [
      "mouseenter",
      "focusin",
      "wheel",
      "scroll",
      "pointerdown",
    ]) {
      node.dispatchEvent(new Event(event));
      expect(rail.className).toBe("cp-scroll-rail");
    }
  });

  it("builds an accessible rail for overflowing chats and removes everything on disposal", () => {
    const node = viewport();
    const appearance = mountAppearance({
      ...defaults,
      alwaysScrollbar: true,
      inactiveScrollbarOpacity: 0.2,
      activeScrollbarOpacity: 0.8,
    });
    cleanup = appearance.dispose;
    const rail = document.querySelector<HTMLElement>("[role=scrollbar]")!;
    expect(rail.hidden).toBe(false);
    expect(rail.getAttribute("aria-valuemax")).toBe("1500");
    expect(rail.style.getPropertyValue("--cp-scroll-opacity")).toBe("0.2");
    expect(rail.style.getPropertyValue("--cp-scroll-active-opacity")).toBe(
      "0.8",
    );
    rail.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    expect(node.scrollTop).toBe(40);
    appearance.dispose();
    expect(document.querySelector("[data-picasso-owned]")).toBeNull();
    expect(document.documentElement.hasAttribute("data-picasso")).toBe(false);
    expect(node.classList.contains("cp-scroll-viewport")).toBe(false);
  });
  it("disabling styling removes the scrollbar", () => {
    viewport();
    const appearance = mountAppearance({ ...defaults, alwaysScrollbar: true });
    cleanup = appearance.dispose;
    expect(document.querySelector(".cp-scroll-rail")).not.toBeNull();
    appearance.update({ ...defaults, enabled: false });
    expect(document.querySelector(".cp-scroll-rail")).toBeNull();
  });

  it("adds the selected spinner to BB's live working and reasoning labels", () => {
    document.body.innerHTML = `
      <div data-thread-window>
        <div id="working" class="mt-4 flex min-h-7 items-center">
          <span class="animate-shine">Working...</span>
        </div>
        <div id="loading" class="mt-4 flex min-h-7 items-center">
          <span class="animate-shine" role="status">Loading...</span>
        </div>
        <div class="mt-4">
          <div class="group/timeline-row">
            <button id="thinking" class="flex min-h-7 items-center" aria-expanded="false">
              <span><span class="animate-shine">Thinking…</span></span>
            </button>
          </div>
        </div>
        <div data-timeline-row-id="step">
          <div class="group/timeline-row">
            <button class="min-h-7"><span class="animate-shine">Reading file</span></button>
          </div>
        </div>
      </div>
      <div class="mt-4 min-h-7"><span class="animate-shine">Outside chat</span></div>`;
    const appearance = mountAppearance({
      ...defaults,
      loader: "matrix",
      loaderSize: 18,
    });
    cleanup = appearance.dispose;
    const style = document.querySelector<HTMLStyleElement>(
      "style[data-picasso-owned]",
    )!;
    expect(
      [...document.querySelectorAll(".cp-chat-spinner")].map(
        (spinner) => spinner.parentElement?.id,
      ),
    ).toEqual(["working", "thinking"]);
    expect(
      getComputedStyle(document.querySelector(".cp-chat-spinner")!).width,
    ).toBe("18px");
    for (const loader of [
      "orbit-duo",
      "petals",
      "morph",
      "atom",
      "counter-rings",
      "radar",
    ] as const) {
      appearance.update({ ...defaults, loader });
      expect(document.querySelectorAll(".cp-chat-spinner")).toHaveLength(2);
      expect(
        document.querySelectorAll("#working .cp-chat-spinner > i"),
      ).toHaveLength(6);
    }
    appearance.update({ ...defaults, loader: "bb" });
    expect(document.querySelector(".cp-chat-spinner")).toBeNull();
  });
  it("adds and removes chat spinners as working labels arrive and finish", async () => {
    vi.useFakeTimers();
    document.body.innerHTML =
      '<div data-thread-window><div id="live" class="mt-4 min-h-7"></div></div>';
    const appearance = mountAppearance({ ...defaults, loader: "petals" });
    cleanup = appearance.dispose;
    const row = document.querySelector("#live")!;
    row.innerHTML = '<span class="animate-shine">Working…</span>';
    await settleChanges();
    expect(row.querySelectorAll(".cp-chat-spinner")).toHaveLength(1);
    row.querySelector(".animate-shine")!.setAttribute("role", "status");
    await settleChanges();
    expect(row.querySelector(".cp-chat-spinner")).toBeNull();
    row.querySelector(".animate-shine")!.removeAttribute("role");
    await settleChanges();
    expect(row.querySelectorAll(".cp-chat-spinner")).toHaveLength(1);
    appearance.update({ ...defaults, loader: "radar", chatSpinner: false });
    expect(row.querySelector(".cp-chat-spinner")).toBeNull();
    appearance.update({ ...defaults, loader: "radar" });
    expect(row.querySelectorAll(".cp-chat-spinner")).toHaveLength(1);
    row.querySelector(".animate-shine")!.remove();
    await settleChanges();
    expect(row.querySelector(".cp-chat-spinner")).toBeNull();
  });

  it("toggles chat and sidebar spinners independently as the thread status changes", async () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<aside><div id="thread-row"></div></aside>';
    const prefs = {
      ...defaults,
      loader: "matrix",
      sidebarLoader: "petals",
    } as const;
    const appearance = mountAppearance({ ...prefs, chatSpinner: false });
    cleanup = appearance.dispose;

    const row = document.querySelector("#thread-row")!;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("aria-label", "Thread working");
    row.append(icon);
    await settleChanges();
    expect(icon.classList.contains("cp-sidebar-spinner-original")).toBe(true);
    expect(row.querySelectorAll(".cp-sidebar-spinner")).toHaveLength(1);
    expect(row.querySelectorAll(".cp-sidebar-spinner > i")).toHaveLength(6);
    expect(chatCss({ ...prefs, chatSpinner: false })).not.toContain(
      ".cp-chat-spinner{",
    );

    icon.setAttribute("aria-label", "Unread thread succeeded");
    await settleChanges();
    expect(row.querySelector(".cp-sidebar-spinner")).toBeNull();
    expect(icon.classList.contains("cp-sidebar-spinner-original")).toBe(false);

    icon.setAttribute("aria-label", "Thread working");
    await settleChanges();
    expect(row.querySelectorAll(".cp-sidebar-spinner")).toHaveLength(1);

    appearance.update({ ...prefs, sidebarSpinner: false });
    expect(row.querySelector(".cp-sidebar-spinner")).toBeNull();
    expect(chatCss({ ...prefs, sidebarSpinner: false })).toContain(
      ".cp-chat-spinner{",
    );

    for (const sidebarLoader of [
      "orbit-duo",
      "petals",
      "morph",
      "atom",
      "counter-rings",
      "radar",
    ] as const) {
      appearance.update({ ...prefs, sidebarLoader });
      expect(row.querySelectorAll(".cp-sidebar-spinner")).toHaveLength(1);
      expect(row.querySelectorAll(".cp-sidebar-spinner > i")).toHaveLength(6);
    }
    appearance.update(prefs);
    expect(row.querySelectorAll(".cp-sidebar-spinner")).toHaveLength(1);
    expect(chatCss(prefs)).toContain(".cp-chat-spinner{");
    appearance.update({ ...prefs, sidebarLoader: "bb" });
    expect(row.querySelector(".cp-sidebar-spinner")).toBeNull();
    expect(chatCss({ ...prefs, sidebarLoader: "bb" })).toContain(
      ".cp-chat-spinner{",
    );
    appearance.update({ ...prefs, chatSpinner: false, sidebarSpinner: false });
    expect(row.querySelector(".cp-sidebar-spinner")).toBeNull();
  });

  it("reads picker colors from the active theme instead of saved overrides", () => {
    const style = document.createElement("style");
    style.textContent = `
      :root {
        --canvas: #141619;
        --surface-recessed: #25272a;
        --ink: #E0E2E4;
        --primary: #82d260;
      }
    `;
    document.head.append(style);
    cleanup = () => style.remove();

    expect(readThemeColors(defaults)).toEqual({
      backgroundColor: "#141619",
      panelColor: "#25272a",
      textColor: "#e0e2e4",
      accentColor: "#82d260",
    });
  });

  it("restacks images on mouse leave only when hover is the trigger", () => {
    document.body.innerHTML = `
      <div data-message-column><div data-markdown-preview>
        <p><img data-markdown-image><img data-markdown-image></p>
      </div></div>`;
    const stack = document.querySelector("p")!;
    const prefs = { ...defaults, imageStacks: true } as const;
    const appearance = mountAppearance({ ...prefs, stackTrigger: "hover" });
    cleanup = appearance.dispose;
    const button = () =>
      document.querySelector<HTMLButtonElement>(".cp-stack-toggle")!;

    expect(stack.getAttribute("data-picasso-stack-more")).toBe("1");
    expect(chatCss(prefs)).toContain(
      'content:"+" attr(data-picasso-stack-more)',
    );

    stack.dispatchEvent(new MouseEvent("mouseenter"));
    expect(stack.classList.contains("cp-stack-open")).toBe(true);
    expect(button().getAttribute("aria-expanded")).toBe("true");

    stack.dispatchEvent(new MouseEvent("mouseleave"));
    expect(stack.classList.contains("cp-stack-open")).toBe(false);
    expect(button().getAttribute("aria-expanded")).toBe("false");

    appearance.update({ ...prefs, stackTrigger: "click" });
    stack.dispatchEvent(new MouseEvent("mouseenter"));
    expect(stack.classList.contains("cp-stack-open")).toBe(false);
    button().click();
    stack.dispatchEvent(new MouseEvent("mouseleave"));
    expect(stack.classList.contains("cp-stack-open")).toBe(true);
    button().click();
    expect(stack.classList.contains("cp-stack-open")).toBe(false);
  });

  it("uses a distinct icon for each callout and updates edited blockquotes", async () => {
    vi.useFakeTimers();
    const icons = {
      note: "ⓘ",
      tip: "✦",
      important: "!",
      warning: "⚠︎",
      caution: "⛔︎",
    };
    document.body.innerHTML = `<div data-message-column><div data-markdown-preview>
      ${Object.keys(icons)
        .map(
          (type) => `<blockquote>[!${type.toUpperCase()}] Example</blockquote>`,
        )
        .join("")}
      <blockquote>Ordinary quote</blockquote>
      <aside data-callout="WARNING">Native callout</aside>
    </div></div>`;
    const appearance = mountAppearance(defaults);
    cleanup = appearance.dispose;
    for (const [type, icon] of Object.entries(icons)) {
      expect(
        document.querySelector(`blockquote[data-picasso-callout="${type}"]`),
      ).not.toBeNull();
      expect(chatCss(defaults)).toContain(
        `[data-callout="${type}" i],[data-picasso-callout="${type}"]){--cp-callout-icon:"${icon}"`,
      );
      expect(chatCss(defaults)).toContain(
        '[data-picasso-callout="warning"]){--cp-callout-icon:"⚠︎";--cp-callout-color:var(--warning,#d97706)',
      );
      expect(chatCss(defaults)).toContain(
        '[data-picasso-callout="caution"]){--cp-callout-icon:"⛔︎";--cp-callout-color:var(--destructive,#e11d48)',
      );
    }
    const quote = document.querySelector("blockquote")!;
    quote.textContent = "[!TIP] Edited";
    await settleChanges();
    expect(quote.dataset.picassoCallout).toBe("tip");
    quote.textContent = "Ordinary quote";
    await settleChanges();
    expect(quote.hasAttribute("data-picasso-callout")).toBe(false);
  });

  it("validates scrollbar limits and rejects font CSS injection", () => {
    expect(
      preferencesSchema.safeParse({ inactiveScrollbarOpacity: 1.01 }).success,
    ).toBe(false);
    expect(
      preferencesSchema.safeParse({ font: "Arial; color:red" }).success,
    ).toBe(false);
    expect(
      preferencesSchema.parse({ inactiveScrollbarOpacity: 0 })
        .inactiveScrollbarOpacity,
    ).toBe(0);
    expect(chatCss({ ...defaults, enabled: false })).toBe("");
  });
  it("restores diff overflow inside the renderer shadow root", () => {
    document.body.innerHTML =
      "<div data-timeline-file-diff><diffs-container></diffs-container></div>";
    const host = document.querySelector("diffs-container")!;
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = '<pre data-diff data-overflow="scroll"></pre>';
    const appearance = mountAppearance({ ...defaults, wrapDiffs: true });
    cleanup = appearance.dispose;
    expect(shadow.querySelector("pre")?.getAttribute("data-overflow")).toBe(
      "wrap",
    );
    appearance.dispose();
    expect(shadow.querySelector("pre")?.getAttribute("data-overflow")).toBe(
      "scroll",
    );
  });
  it("marks scrollbar drags as user scrolling so BB does not restore the bottom anchor", () => {
    const node = viewport();
    let top = 750;
    let intent = false;
    node.addEventListener("wheel", () => {
      intent = true;
    });
    // Model BB's bottom anchor: unannounced programmatic scrolls snap back.
    Object.defineProperty(node, "scrollTop", {
      configurable: true,
      get: () => top,
      set: (value: number) => {
        top = intent ? value : 1500;
      },
    });
    const appearance = mountAppearance({ ...defaults, alwaysScrollbar: true });
    cleanup = appearance.dispose;
    const rail = document.querySelector<HTMLElement>(".cp-scroll-rail")!;
    const thumb = rail.querySelector<HTMLElement>(".cp-scroll-thumb")!;
    rail.setPointerCapture = vi.fn();
    Object.defineProperty(rail, "clientHeight", { value: 500 });
    Object.defineProperty(thumb, "offsetHeight", { value: 200 });
    const pointer = (type: string, y: number) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientY: y,
      });
      Object.defineProperty(event, "pointerId", { value: 42 });
      return event;
    };
    thumb.dispatchEvent(pointer("pointerdown", 300));
    window.dispatchEvent(pointer("pointermove", 200));
    expect(intent).toBe(true);
    expect(node.scrollTop).toBe(250);
    window.dispatchEvent(pointer("pointerup", 200));
    window.dispatchEvent(pointer("pointermove", 100));
    expect(node.scrollTop).toBe(250);
    appearance.dispose();
    window.dispatchEvent(pointer("pointermove", 50));
    expect(node.scrollTop).toBe(250);
  });
});

function fourChats() {
  document.body.innerHTML = Array.from(
    { length: 4 },
    () =>
      '<section class="thread-scrollbar"><div data-timeline-row-list><div data-message-column><div class="ml-auto"><div data-markdown-preview style="line-height:20px">Prompt</div></div><div class="reply">Response</div></div></div></section>',
  ).join("");
}
async function settleChanges() {
  await Promise.resolve();
  await vi.advanceTimersByTimeAsync(120);
}
describe("multi-chat performance", () => {
  it("does not scan all chats during streaming", async () => {
    vi.useFakeTimers();
    fourChats();
    const a = mountAppearance({
      ...defaults,
      alwaysScrollbar: false,
    });
    cleanup = a.dispose;
    const query = vi.spyOn(document, "querySelectorAll");
    for (let i = 0; i < 3; i++) {
      document
        .querySelector(".reply")!
        .append(document.createTextNode(" streamed"));
      await settleChanges();
    }
    expect(query).not.toHaveBeenCalled();
    const unrelated = document.createElement("aside");
    unrelated.textContent = "Sidebar update";
    document.body.append(unrelated);
    await settleChanges();
    expect(query).not.toHaveBeenCalled();
  });
  it("finds new panels and removes scrollbars for closed panels", async () => {
    vi.useFakeTimers();
    fourChats();
    const a = mountAppearance({
      ...defaults,
      alwaysScrollbar: true,
    });
    cleanup = a.dispose;
    expect(document.querySelectorAll(".cp-scroll-rail")).toHaveLength(4);
    const panel = document.createElement("section");
    panel.className = "thread-scrollbar";
    panel.innerHTML = "<div data-timeline-row-list></div>";
    document.body.append(panel);
    await settleChanges();
    expect(document.querySelectorAll(".cp-scroll-rail")).toHaveLength(5);
    document.querySelector("section")!.remove();
    await settleChanges();
    expect(document.querySelectorAll(".cp-scroll-rail")).toHaveLength(4);
  });
  it("uses the chat scrollbar settings for the Code Theme preview", async () => {
    vi.useFakeTimers();
    viewport();
    const prefs = {
      ...defaults,
      alwaysScrollbar: true,
      inactiveScrollbarOpacity: 0.2,
      activeScrollbarOpacity: 0.8,
    };
    const appearance = mountAppearance(prefs);
    cleanup = appearance.dispose;

    const preview = document.createElement("aside");
    preview.setAttribute("data-cp-code-preview", "");
    document.body.append(preview);
    await settleChanges();

    const rail = document.querySelector<HTMLElement>(
      '[aria-label="Code preview scrollbar"]',
    );
    expect(rail?.classList.contains("cp-scroll-rail")).toBe(true);
    expect(rail?.style.getPropertyValue("--cp-scroll-opacity")).toBe("0.2");
    expect(rail?.style.getPropertyValue("--cp-scroll-active-opacity")).toBe(
      "0.8",
    );
    expect(preview.classList.contains("cp-scroll-viewport")).toBe(true);

    preview.remove();
    await settleChanges();
    expect(rail?.isConnected).toBe(false);
    expect(
      document.querySelector('[aria-label="Chat scrollbar"]'),
    ).not.toBeNull();
  });
  it("uses the same draggable rail for file preview formats", async () => {
    vi.useFakeTimers();
    const chat = viewport();
    const prefs = {
      ...defaults,
      alwaysScrollbar: true,
      inactiveScrollbarOpacity: 0.15,
      activeScrollbarOpacity: 0.4,
    };
    const appearance = mountAppearance(prefs);
    cleanup = appearance.dispose;

    const source = document.createElement("div");
    source.setAttribute("data-bb-source-code-viewport", "");
    const markdown = document.createElement("div");
    const csv = document.createElement("div");
    csv.className = "persistent-scrollbar";
    csv.innerHTML = '<table aria-label="example.csv CSV preview"></table>';
    for (const element of [source, markdown, csv]) {
      Object.defineProperties(element, {
        scrollHeight: { value: 2000 },
        clientHeight: { value: 500 },
      });
      element.getBoundingClientRect = chat.getBoundingClientRect;
      document.body.append(element);
    }
    await settleChanges();
    markdown.setAttribute("data-file-preview-scroll-container", "");
    await settleChanges();

    const railSelector = '[aria-label="File preview scrollbar"]';
    expect(document.querySelectorAll(railSelector)).toHaveLength(3);
    const rail = [...document.querySelectorAll<HTMLElement>(railSelector)].find(
      (element) => element.getAttribute("aria-controls") === source.id,
    )!;
    expect(rail.hidden).toBe(false);
    expect(rail.style.getPropertyValue("--cp-scroll-opacity")).toBe("0.15");
    expect(rail.style.getPropertyValue("--cp-scroll-active-opacity")).toBe(
      "0.4",
    );
    rail.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown" }));
    expect(source.scrollTop).toBe(450);
    expect(chat.scrollTop).toBe(0);

    markdown.removeAttribute("data-file-preview-scroll-container");
    csv.remove();
    await settleChanges();
    expect(document.querySelectorAll(railSelector)).toHaveLength(1);
    expect(markdown.classList.contains("cp-file-scroll-viewport")).toBe(false);

    appearance.update({ ...prefs, alwaysScrollbar: false });
    expect(document.querySelector(railSelector)).toBeNull();
    expect(source.classList.contains("cp-file-scroll-viewport")).toBe(false);
  });
  it("keeps Monaco's vertical thumb visible only for overflowing files", () => {
    const callbacks: ResizeObserverCallback[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: ResizeObserverCallback) {
          callbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    document.body.innerHTML = `
      <div class="monaco-editor"><div class="editor-scrollable">
        <div class="invisible scrollbar vertical"><div class="slider"></div></div>
        <div class="invisible scrollbar horizontal"><div class="slider"></div></div>
      </div></div>`;
    const track = document.querySelector<HTMLElement>(".scrollbar.vertical")!;
    const slider = track.firstElementChild as HTMLElement;
    let sliderHeight = 200;
    Object.defineProperty(track, "clientHeight", { value: 200 });
    Object.defineProperty(slider, "offsetHeight", { get: () => sliderHeight });

    const prefs = {
      ...defaults,
      alwaysScrollbar: true,
      inactiveScrollbarOpacity: 0.15,
      activeScrollbarOpacity: 0.4,
    };
    const appearance = mountAppearance(prefs);
    cleanup = appearance.dispose;
    expect(track.classList.contains("cp-monaco-scrollbar")).toBe(false);

    sliderHeight = 80;
    callbacks[0]([], {} as ResizeObserver);
    expect(track.classList.contains("cp-monaco-scrollbar")).toBe(true);
    expect(
      document.querySelector(".horizontal.cp-monaco-scrollbar"),
    ).toBeNull();
    expect(chatCss(prefs)).toContain("opacity:0.15");
    expect(chatCss(prefs)).toContain(".slider.active{opacity:0.4}");

    sliderHeight = 200;
    callbacks[0]([], {} as ResizeObserver);
    expect(track.classList.contains("cp-monaco-scrollbar")).toBe(false);
    sliderHeight = 80;
    callbacks[0]([], {} as ResizeObserver);
    appearance.update({ ...prefs, alwaysScrollbar: false });
    expect(track.classList.contains("cp-monaco-scrollbar")).toBe(false);
  });
  it("keeps mounted scrollbars and styles when only palette preferences change", () => {
    fourChats();
    const prefs = { ...defaults, alwaysScrollbar: true };
    const appearance = mountAppearance(prefs);
    cleanup = appearance.dispose;
    const rails = [...document.querySelectorAll(".cp-scroll-rail")];
    const css = document.head.querySelector(
      "style[data-picasso-owned]",
    )?.firstChild;
    expect(rails).toHaveLength(4);
    appearance.update({
      ...prefs,
      themeVariant: "tokyo-night",
      themeAccents: { "tokyo-night": "#112233" },
      themeGradients: false,
    });
    [...document.querySelectorAll(".cp-scroll-rail")].forEach((rail, index) => {
      expect(rail).toBe(rails[index]);
    });
    expect(document.querySelectorAll(".cp-scroll-rail")).toHaveLength(4);
    expect(
      document.head.querySelector("style[data-picasso-owned]")?.firstChild,
    ).toBe(css);
  });
  it("coalesces scroll events to one layout read per frame and cancels on disposal", () => {
    vi.useFakeTimers();
    const node = viewport();
    const read = vi.spyOn(node, "getBoundingClientRect");
    const a = mountAppearance({ ...defaults, alwaysScrollbar: true });
    cleanup = a.dispose;
    read.mockClear();
    for (let i = 0; i < 10; i++) node.dispatchEvent(new Event("scroll"));
    expect(read).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20);
    expect(read).toHaveBeenCalledTimes(1);
    node.dispatchEvent(new Event("scroll"));
    a.dispose();
    vi.advanceTimersByTime(20);
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe("decoration updates", () => {
  function stack() {
    const node = viewport();
    node.querySelector("[data-timeline-row-list]")!.innerHTML =
      "<div data-message-column><div data-markdown-preview><p><img data-markdown-image><img data-markdown-image></p></div></div>";
    const prefs = { ...defaults, imageStacks: true, alwaysScrollbar: true };
    const appearance = mountAppearance(prefs);
    cleanup = appearance.dispose;
    return { prefs, appearance, paragraph: node.querySelector("p")! };
  }
  it("preserves expanded stacks and the same rail during CSS-only edits", () => {
    const { prefs, appearance, paragraph } = stack();
    paragraph
      .parentElement!.querySelector<HTMLButtonElement>(".cp-stack-toggle")!
      .click();
    const rail = document.querySelector(".cp-scroll-rail");
    const css = document.head.querySelector("style[data-picasso-owned]")!;
    const before = css.textContent;
    appearance.update({ ...prefs, fontSize: 20 });
    expect(paragraph.classList.contains("cp-stack-open")).toBe(true);
    expect(document.querySelector(".cp-scroll-rail")).toBe(rail);
    expect(css.textContent).not.toBe(before);
    appearance.update({ ...prefs, imageStacks: false });
    expect(paragraph.classList.contains("cp-stack")).toBe(false);
    expect(
      paragraph.parentElement!.querySelector(".cp-stack-toggle"),
    ).toBeNull();
  });
  it.each(["text", "one image", "text node"])(
    "cleans up when a stack becomes %s",
    async (change) => {
      vi.useFakeTimers();
      const { paragraph } = stack();
      if (change === "text") paragraph.innerHTML = "Only text remains";
      if (change === "one image") paragraph.querySelector("img")!.remove();
      if (change === "text node")
        paragraph.append(document.createTextNode("caption"));
      await settleChanges();
      expect(paragraph.classList.contains("cp-stack")).toBe(false);
      expect(paragraph.hasAttribute("data-picasso-stack-more")).toBe(false);
      expect(
        paragraph.parentElement!.querySelector(".cp-stack-toggle"),
      ).toBeNull();
    },
  );
  it("keeps a valid stack and updates its badge as more images arrive", async () => {
    vi.useFakeTimers();
    const { paragraph } = stack();
    const toggle =
      paragraph.parentElement!.querySelector<HTMLButtonElement>(
        ".cp-stack-toggle",
      )!;
    toggle.click();
    const img = document.createElement("img");
    img.setAttribute("data-markdown-image", "");
    paragraph.append(img);
    await settleChanges();
    expect(paragraph.classList.contains("cp-stack-open")).toBe(true);
    expect(paragraph.getAttribute("data-picasso-stack-more")).toBe("2");
    expect(paragraph.parentElement!.querySelector(".cp-stack-toggle")).toBe(
      toggle,
    );
  });
  it("updates spinner decorations when their controls change", () => {
    document.body.innerHTML =
      '<div data-message-column><div role="status" aria-label="Working"></div></div><span aria-label="Thread working"></span>';
    const appearance = mountAppearance({ ...defaults, sidebarLoader: "bb" });
    cleanup = appearance.dispose;
    expect(document.querySelector(".cp-sidebar-spinner")).toBeNull();
    appearance.update({ ...defaults, sidebarLoader: "matrix" });
    expect(document.querySelector(".cp-sidebar-spinner")).not.toBeNull();
    appearance.update({ ...defaults, sidebarSpinner: false });
    expect(document.querySelector(".cp-sidebar-spinner")).toBeNull();
  });
});
