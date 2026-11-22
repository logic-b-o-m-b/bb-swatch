import type { Preferences } from "./preferences";
import { chatCss } from "./styles";
import { chatWorkingRows } from "./sidebar-spinners";

let scrollbarId = 0;
const sidebarWorkingIcon =
  '[aria-label="Thread working"]:not([data-picasso-owned])';

const chatScrollViewport = ".thread-scrollbar:has([data-timeline-row-list])";
const codeScrollViewport = "[data-cp-code-preview]";
const markdownScrollViewport = "[data-file-preview-scroll-container]";
const fileScrollViewport = [
  "[data-bb-source-code-viewport]",
  markdownScrollViewport,
  '.persistent-scrollbar:has(> table[aria-label$=" CSV preview"])',
].join(",");
const scrollViewport = `${chatScrollViewport},${codeScrollViewport},${fileScrollViewport}`;
const monacoScrollbar =
  ".monaco-editor .editor-scrollable > .scrollbar.vertical";

const decorationPreferences = [
  "activeScrollbarOpacity",
  "alwaysScrollbar",
  "enabled",
  "imageStacks",
  "inactiveScrollbarOpacity",
  "sidebarSpinner",
  "sidebarLoader",
  "chatSpinner",
  "loader",
  "stackTrigger",
  "wrapDiffs",
] as const satisfies readonly (keyof Preferences)[];

/** Current value of a theme token as #rrggbb, or the fallback. */
export function readTokenColor(token: string, fallback: string) {
  return makeColorReader()(token, fallback);
}
function makeColorReader() {
  const style = getComputedStyle(document.documentElement);
  let canvas: CanvasRenderingContext2D | null | undefined;
  const color = (token: string, fallback: string) => {
    const value = style.getPropertyValue(token).trim();
    if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
    if (!value || !CSS.supports("color", value)) return fallback;

    // Color inputs only accept hex. Resolve RGB and other CSS color formats to sRGB.
    if (canvas === undefined) {
      const sample = document.createElement("canvas");
      sample.width = sample.height = 1;
      canvas = sample.getContext("2d", { willReadFrequently: true });
    }
    if (!canvas) return fallback;
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = value;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, alpha] = canvas.getImageData(0, 0, 1, 1).data;
    if (alpha === 0) return fallback;
    return `#${[r, g, b].map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  };

  return color;
}
export function readThemeColors(prefs: Preferences) {
  const color = makeColorReader();
  return {
    backgroundColor: color("--canvas", prefs.backgroundColor),
    panelColor: color("--surface-recessed", prefs.panelColor),
    textColor: color("--ink", prefs.textColor),
    accentColor: color("--primary", prefs.accentColor),
  };
}

export function mountAppearance(initial: Preferences) {
  let prefs = initial;
  let stopped = false;
  let appliedCss: string | undefined;
  const style = document.createElement("style");
  style.dataset.picassoOwned = "";
  document.head.append(style);
  const owned = new Set<Element>();
  const cleanups = new Map<Element, () => void>();
  const rails = new Map<HTMLElement, () => void>();
  let scheduled = 0;
  let frame = 0;
  const dirty = new Set<Element>();
  const pendingRails = new Map<HTMLElement, () => () => void>();
  function flushRails() {
    frame = 0;
    // All panels read layout before any panel writes styles.
    const writes = [...pendingRails.values()].map((measure) => measure());
    pendingRails.clear();
    for (const write of writes) write();
  }
  function select<T extends Element>(root: ParentNode, selector: string): T[] {
    return [
      ...(root instanceof Element && root.matches(selector) ? [root as T] : []),
      ...root.querySelectorAll<T>(selector),
    ];
  }
  const own = <T extends Element>(element: T): T => {
    element.setAttribute("data-picasso-owned", "");
    owned.add(element);
    return element;
  };
  function scrollbar(viewport: HTMLElement) {
    const chat = viewport.matches(chatScrollViewport);
    const filePreview = viewport.matches(fileScrollViewport);
    const rail = own(document.createElement("div"));
    rail.className = "cp-scroll-rail";
    rail.setAttribute("role", "scrollbar");
    rail.setAttribute(
      "aria-label",
      chat
        ? "Chat scrollbar"
        : filePreview
          ? "File preview scrollbar"
          : "Code preview scrollbar",
    );
    rail.setAttribute("aria-orientation", "vertical");
    rail.setAttribute("aria-valuemin", "0");
    rail.tabIndex = 0;
    const oldId = viewport.getAttribute("id");
    if (!viewport.id) viewport.id = `picasso-scroll-${++scrollbarId}`;
    rail.setAttribute("aria-controls", viewport.id);
    const thumb = document.createElement("div");
    thumb.className = "cp-scroll-thumb";
    rail.append(thumb);
    document.body.append(rail);
    const viewportClass = filePreview
      ? "cp-file-scroll-viewport"
      : "cp-scroll-viewport";
    viewport.classList.add(viewportClass);
    const controller = new AbortController();
    const opts = { signal: controller.signal };
    let drag: { y: number; top: number; pointerId: number } | null = null;
    rail.style.setProperty(
      "--cp-scroll-opacity",
      String(prefs.inactiveScrollbarOpacity),
    );
    rail.style.setProperty(
      "--cp-scroll-active-opacity",
      String(prefs.activeScrollbarOpacity),
    );
    function requestUpdate() {
      pendingRails.set(viewport, measure);
      if (!frame) frame = requestAnimationFrame(flushRails);
    }
    let lastMax = -1;
    let lastTop = -1;
    let lastThumbOffset = -1;
    let lastGeometry = "";
    function measure() {
      const rect = viewport.getBoundingClientRect();
      const { clientHeight, scrollHeight, scrollTop } = viewport;
      const max = Math.max(0, scrollHeight - clientHeight);
      const height = Math.max(
        0,
        Math.min(
          filePreview ? clientHeight : rect.height,
          window.innerHeight - rect.top,
        ) - 8,
      );
      const track = Math.max(1, height);
      const size = Math.min(
        track,
        Math.max(28, (track * clientHeight) / Math.max(1, scrollHeight)),
      );
      const top = Math.max(0, rect.top) + 4;
      const left = rect.right - 14;
      const hidden = max <= 1 || rect.height < 20 || rect.width < 20;
      const geometry = `${top},${left},${height},${size},${hidden}`;
      const offset = max ? ((track - size) * scrollTop) / max : 0;
      const roundedMax = Math.round(max);
      const roundedTop = Math.round(scrollTop);
      return () => {
        if (geometry !== lastGeometry) {
          lastGeometry = geometry;
          rail.hidden = hidden;
          Object.assign(rail.style, {
            top: `${top}px`,
            left: `${left}px`,
            height: `${height}px`,
          });
          thumb.style.height = `${size}px`;
        }
        if (offset !== lastThumbOffset) {
          lastThumbOffset = offset;
          thumb.style.transform = `translateY(${offset}px)`;
        }
        if (roundedMax !== lastMax) {
          lastMax = roundedMax;
          rail.setAttribute("aria-valuemax", String(roundedMax));
        }
        if (roundedTop !== lastTop) {
          lastTop = roundedTop;
          rail.setAttribute("aria-valuenow", String(roundedTop));
        }
      };
    }
    function scrollTo(top: number) {
      const next = Math.max(
        0,
        Math.min(top, viewport.scrollHeight - viewport.clientHeight),
      );
      const delta = next - viewport.scrollTop;
      if (!delta) return;
      // The rail is a portal outside BB's scroll viewport. Signal the user's
      // intent there before writing scrollTop, so BB releases its bottom anchor
      // instead of undoing the drag when the timeline streams or remeasures.
      if (chat) {
        viewport.dispatchEvent(
          new WheelEvent("wheel", { bubbles: true, deltaY: delta }),
        );
      }
      viewport.scrollTop = next;
      requestUpdate();
    }
    viewport.addEventListener("scroll", requestUpdate, {
      ...opts,
      passive: true,
    });
    rail.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button !== 0 || drag) return;
        event.preventDefault();
        rail.focus({ preventScroll: true });
        try {
          rail.setPointerCapture(event.pointerId);
        } catch {
          /* Window listeners also cover browsers without capture. */
        }
        if (event.target !== thumb) {
          const max = viewport.scrollHeight - viewport.clientHeight;
          scrollTo(
            ((event.clientY -
              rail.getBoundingClientRect().top -
              thumb.offsetHeight / 2) /
              Math.max(1, rail.clientHeight - thumb.offsetHeight)) *
              max,
          );
        }
        drag = {
          y: event.clientY,
          top: viewport.scrollTop,
          pointerId: event.pointerId,
        };
        rail.classList.add("cp-dragging");
      },
      opts,
    );
    window.addEventListener(
      "pointermove",
      (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        event.preventDefault();
        scrollTo(
          drag.top +
            ((event.clientY - drag.y) *
              (viewport.scrollHeight - viewport.clientHeight)) /
              Math.max(1, rail.clientHeight - thumb.offsetHeight),
        );
      },
      { ...opts, capture: true, passive: false },
    );
    const endDrag = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      drag = null;
      rail.classList.remove("cp-dragging");
    };
    window.addEventListener("pointerup", endDrag, { ...opts, capture: true });
    window.addEventListener("pointercancel", endDrag, {
      ...opts,
      capture: true,
    });
    rail.addEventListener("lostpointercapture", endDrag, opts);
    rail.addEventListener(
      "keydown",
      (event) => {
        const delta: Record<string, number> = {
          ArrowDown: 40,
          ArrowUp: -40,
          PageDown: viewport.clientHeight * 0.9,
          PageUp: -viewport.clientHeight * 0.9,
          Home: -viewport.scrollHeight,
          End: viewport.scrollHeight,
        };
        if (event.key in delta) {
          event.preventDefault();
          scrollTo(viewport.scrollTop + delta[event.key]);
        }
      },
      opts,
    );
    rail.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        scrollTo(viewport.scrollTop + event.deltaY);
      },
      { ...opts, passive: false },
    );
    window.addEventListener("resize", requestUpdate, opts);
    // Also follows split-pane resizing and streamed content without polling.
    const resize = new ResizeObserver(requestUpdate);
    resize.observe(viewport);
    if (!chat) {
      for (const child of viewport.children) resize.observe(child);
    } else if (viewport.firstElementChild) {
      resize.observe(viewport.firstElementChild);
    }
    measure()();
    rails.set(viewport, () => {
      pendingRails.delete(viewport);
      controller.abort();
      resize.disconnect();
      rail.remove();
      owned.delete(rail);
      viewport.classList.remove(viewportClass);
      if (oldId === null) viewport.removeAttribute("id");
    });
  }
  function decorate(root: ParentNode = document) {
    if (stopped || !prefs.enabled) return;
    if (prefs.alwaysScrollbar) {
      const enclosingViewport =
        root instanceof Element
          ? root.closest<HTMLElement>(scrollViewport)
          : null;
      if (enclosingViewport && !rails.has(enclosingViewport))
        scrollbar(enclosingViewport);
      for (const viewport of select<HTMLElement>(root, scrollViewport))
        if (!rails.has(viewport)) scrollbar(viewport);
      for (const track of select<HTMLElement>(root, monacoScrollbar)) {
        if (cleanups.has(track)) continue;
        const slider = track.querySelector<HTMLElement>(":scope > .slider");
        if (!slider) continue;
        // Monaco renders a full-height thumb when the editor does not overflow.
        const update = () => {
          track.classList.toggle(
            "cp-monaco-scrollbar",
            slider.offsetHeight > 0 && slider.offsetHeight < track.clientHeight,
          );
        };
        const resize = new ResizeObserver(update);
        resize.observe(track);
        resize.observe(slider);
        update();
        cleanups.set(track, () => {
          resize.disconnect();
          track.classList.remove("cp-monaco-scrollbar");
        });
      }
    }
    if (prefs.wrapDiffs)
      for (const host of select<HTMLElement>(
        root,
        "[data-timeline-file-diff] diffs-container",
      )) {
        if (cleanups.has(host) || !host.shadowRoot) continue;
        const root = host.shadowRoot;
        const original = new Map<Element, string | null>();
        const wrap = () => {
          for (const pre of root.querySelectorAll("pre[data-diff]")) {
            if (!original.has(pre))
              original.set(pre, pre.getAttribute("data-overflow"));
            if (pre.getAttribute("data-overflow") !== "wrap")
              pre.setAttribute("data-overflow", "wrap");
          }
        };
        const changes = new MutationObserver(wrap);
        changes.observe(root, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["data-overflow"],
        });
        wrap();
        cleanups.set(host, () => {
          changes.disconnect();
          for (const [node, value] of original)
            if (node.getAttribute("data-overflow") === "wrap") {
              if (value === null) node.removeAttribute("data-overflow");
              else node.setAttribute("data-overflow", value);
            }
        });
      }
    for (const quote of select<HTMLElement>(
      root,
      "[data-message-column] blockquote",
    )) {
      const type = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/
        .exec(quote.textContent ?? "")?.[1]
        .toLowerCase();
      if (!type) {
        if (quote.hasAttribute("data-picasso-callout")) {
          cleanups.get(quote)?.();
          cleanups.delete(quote);
        }
        continue;
      }
      if (quote.getAttribute("data-picasso-callout") !== type)
        quote.setAttribute("data-picasso-callout", type);
      if (!cleanups.has(quote))
        cleanups.set(quote, () =>
          quote.removeAttribute("data-picasso-callout"),
        );
    }
    if (prefs.imageStacks)
      for (const parent of select<HTMLElement>(
        root,
        "[data-message-column] [data-markdown-preview] p",
      )) {
        const imageCount = parent.querySelectorAll(
          "img[data-markdown-image]",
        ).length;
        if (imageCount < 2 || parent.textContent?.trim()) {
          cleanups.get(parent)?.();
          cleanups.delete(parent);
          continue;
        }
        // Keep the "+N" badge current when more images stream into a stack.
        const hidden = String(imageCount - 1);
        if (parent.getAttribute("data-picasso-stack-more") !== hidden)
          parent.setAttribute("data-picasso-stack-more", hidden);
        if (cleanups.has(parent)) continue;
        parent.classList.add("cp-stack");
        const button = own(document.createElement("button"));
        button.type = "button";
        button.className = "cp-stack-toggle";
        button.textContent = "Expand images";
        button.setAttribute("aria-expanded", "false");
        parent.after(button);
        const setOpen = (open: boolean) => {
          parent.classList.toggle("cp-stack-open", open);
          button.textContent = open ? "Stack images" : "Expand images";
          button.setAttribute("aria-expanded", String(open));
        };
        const toggle = () =>
          setOpen(!parent.classList.contains("cp-stack-open"));
        const openOnHover = () => setOpen(true);
        const closeOnLeave = () => setOpen(false);
        if (prefs.stackTrigger === "hover") {
          parent.addEventListener("mouseenter", openOnHover);
          parent.addEventListener("mouseleave", closeOnLeave);
        }
        button.addEventListener("click", toggle);
        cleanups.set(parent, () => {
          parent.classList.remove("cp-stack", "cp-stack-open");
          parent.removeAttribute("data-picasso-stack-more");
          parent.removeEventListener("mouseenter", openOnHover);
          parent.removeEventListener("mouseleave", closeOnLeave);
          button.removeEventListener("click", toggle);
          button.remove();
          owned.delete(button);
        });
      }
    if (prefs.chatSpinner && prefs.loader !== "bb")
      for (const row of select(root, chatWorkingRows)) {
        if (cleanups.has(row)) continue;
        const spinner = own(document.createElement("span"));
        spinner.className = "cp-chat-spinner";
        spinner.setAttribute("aria-hidden", "true");
        for (let i = 0; i < 6; i++) spinner.append(document.createElement("i"));
        row.classList.add("cp-chat-spinner-host");
        row.prepend(spinner);
        cleanups.set(row, () => {
          row.classList.remove("cp-chat-spinner-host");
          spinner.remove();
          owned.delete(spinner);
        });
      }
    if (prefs.sidebarSpinner && prefs.sidebarLoader !== "bb")
      for (const original of select(root, sidebarWorkingIcon)) {
        if (cleanups.has(original)) continue;
        const spinner = own(document.createElement("span"));
        spinner.className = "cp-sidebar-spinner";
        spinner.setAttribute("role", "img");
        spinner.setAttribute("aria-label", "Thread working");
        for (let i = 0; i < 6; i++) {
          const part = document.createElement("i");
          part.setAttribute("aria-hidden", "true");
          spinner.append(part);
        }
        original.classList.add("cp-sidebar-spinner-original");
        original.after(spinner);
        cleanups.set(original, () => {
          original.classList.remove("cp-sidebar-spinner-original");
          spinner.remove();
          owned.delete(spinner);
        });
      }
  }
  function prune() {
    for (const [node, dispose] of cleanups)
      if (
        !node.isConnected ||
        (node instanceof Element &&
          node.classList.contains("cp-chat-spinner-host") &&
          !node.matches(chatWorkingRows))
      ) {
        dispose();
        cleanups.delete(node);
      }
    for (const [node, dispose] of rails)
      if (!node.isConnected || !node.matches(scrollViewport)) {
        dispose();
        rails.delete(node);
      }
  }
  function schedule() {
    if (!scheduled && !stopped && prefs.enabled)
      scheduled = window.setTimeout(() => {
        scheduled = 0;
        prune();
        const roots = [...dirty].filter((node) => node.isConnected);
        dirty.clear();
        for (const root of roots)
          if (!roots.some((other) => other !== root && other.contains(root)))
            decorate(root);
      }, 100);
  }
  const relevant = `[data-message-column],.thread-scrollbar,[data-timeline-row-list],[data-timeline-file-diff],${codeScrollViewport},${fileScrollViewport},${monacoScrollbar},${sidebarWorkingIcon},${chatWorkingRows}`;
  const observer = new MutationObserver((records) => {
    if (!prefs.enabled) return;
    let removed = false;
    for (const record of records) {
      const target =
        record.target instanceof Element
          ? record.target
          : record.target.parentElement;
      if (target?.closest("[data-picasso-owned]")) continue;
      if (record.type === "attributes") {
        const chatRow = target?.closest(
          `${chatWorkingRows},.cp-chat-spinner-host`,
        );
        if (chatRow) dirty.add(chatRow);
        if (record.attributeName === "data-file-preview-scroll-container") {
          if (target) dirty.add(target);
          continue;
        }
        if (target?.matches(sidebarWorkingIcon)) dirty.add(target);
        else if (target?.classList.contains("cp-sidebar-spinner-original")) {
          cleanups.get(target)?.();
          cleanups.delete(target);
        }
        continue;
      }
      const changed = [...record.addedNodes, ...record.removedNodes].filter(
        (node) =>
          !(node instanceof Element && node.hasAttribute("data-picasso-owned")),
      );
      if (record.type !== "characterData" && !changed.length) continue;
      removed ||= record.removedNodes.length > 0;
      const chatRow = target?.closest(
        `${chatWorkingRows},.cp-chat-spinner-host`,
      );
      if (chatRow) dirty.add(chatRow);
      const enclosing = target?.closest(
        `[data-message-column],${monacoScrollbar}`,
      );
      if (enclosing) dirty.add(enclosing);
      else {
        // A new panel, message or sidebar indicator can arrive anywhere in BB.
        // Inspect only added subtrees, never rescan all open chats.
        for (const node of record.addedNodes)
          if (
            node instanceof Element &&
            (node.matches(relevant) || node.querySelector(relevant))
          )
            dirty.add(node);
      }
    }
    if (dirty.size || removed) schedule();
  });
  function clear() {
    clearTimeout(scheduled);
    scheduled = 0;
    cancelAnimationFrame(frame);
    frame = 0;
    pendingRails.clear();
    dirty.clear();
    for (const dispose of cleanups.values()) dispose();
    cleanups.clear();
    for (const dispose of rails.values()) dispose();
    rails.clear();
  }
  function update(next: Preferences) {
    const first = appliedCss === undefined;
    if (!first && next === prefs) return;
    const css = chatCss(next);
    const cssChanged = css !== appliedCss;
    const decorationsChanged = decorationPreferences.some(
      (key) => prefs[key] !== next[key],
    );
    const enabledChanged = prefs.enabled !== next.enabled;
    prefs = next;
    if (!first && !cssChanged && !decorationsChanged) return;

    if (cssChanged) {
      appliedCss = css;
      style.textContent = css;
    }
    if (!first && !decorationsChanged) return;
    clear();
    document.documentElement.toggleAttribute("data-picasso", prefs.enabled);
    if (first || enabledChanged) {
      if (prefs.enabled)
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: [
            "aria-label",
            "role",
            "data-file-preview-scroll-container",
          ],
        });
      else observer.disconnect();
    }
    decorate();
  }
  update(prefs);
  return {
    update,
    dispose() {
      stopped = true;
      observer.disconnect();
      clearTimeout(scheduled);
      clear();
      for (const node of owned) node.remove();
      owned.clear();
      style.remove();
      document.documentElement.removeAttribute("data-picasso");
    },
  };
}
