import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type CSSProperties,
} from "react";
import {
  definePluginApp,
  useRpc,
  useRealtime,
  useRealtimeConnectionState,
  useSidebarSplitLayout,
  type PluginSidebarSplitLayout,
  useSdk,
  Markdown,
  experimental_Diff as Diff,
  experimental_useCodeTheme as useCodeTheme,
  experimental_Icon as Icon,
  type ExperimentalCodeFenceRendererProps,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";
import {
  defaults,
  mergePreferences,
  composePatches,
  withoutConfirmed,
  contrastRatio,
  loaderOptions,
  sidebarLoaderOptions,
  preferencesSchema,
  themeFileKeys,
  keptThemeSettings,
  defaultGradientIntensity,
  type Preferences,
  type PreferencesPatch,
} from "./preferences";
import { mountAppearance, readTokenColor } from "./dom";
import { chatCss } from "./styles";
import { chatCodeThemeCss } from "./chat-code-theme";
import { CodeThemePicker } from "./code-theme-picker";
import { ThemePicker } from "./theme-picker";
import {
  themeFileLinkDefault,
  themeVariants,
  type ThemeVariant,
} from "./theme-variants";
import { picassoCodeThemeId, legacyPicassoThemeId } from "./code-themes";
import "./app.css";

type State = {
  prefs: Preferences;
  loaded: boolean;
  pending: number;
  error: string | null;
  unsaved: PreferencesPatch | null;
};
let state: State = {
  prefs: defaults,
  loaded: false,
  pending: 0,
  error: null,
  unsaved: null,
};
const listeners = new Set<() => void>();
function emit(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
function useAppearance() {
  return useSyncExternalStore(
    useCallback((fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    }, []),
    () => state,
  );
}
let save: (patch: PreferencesPatch) => Promise<boolean> = async () => false;
let splitLayout: PluginSidebarSplitLayout | null = null;
let retrySave: () => Promise<boolean> = async () => false;
let reset: () => void = () => {};
function AppearanceService() {
  const { theme } = useCodeTheme();
  const layout = useSidebarSplitLayout();
  useLayoutEffect(() => {
    splitLayout = layout;
    return () => {
      splitLayout = null;
    };
  }, [layout]);
  const connection = useRealtimeConnectionState();
  const previousConnection = useRef(connection);
  const { loaded, pending, prefs } = useAppearance();
  const sdk = useSdk();
  const rpc = useRpc<typeof rpcContract>();
  const [active, setActive] = useState(false);
  // BB keeps the theme CSS it read when the theme was set. The server rewrites
  // Picasso's theme file on palette changes, so set the theme again once the
  // update has landed. The first pass also picks up a file regenerated at start.
  const paletteKey = loaded
    ? JSON.stringify(themeFileKeys.map((key) => prefs[key]))
    : "";
  const appliedPalette = useRef<string | undefined>(undefined);

  useEffect(() => {
    let request: AbortController | undefined;
    async function refreshTheme() {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      try {
        const appearance = await sdk.theme.get({ signal });
        if (signal.aborted) return;
        // Preserve an active installation when its theme id becomes lowercase.
        if (appearance.themeId === legacyPicassoThemeId) {
          await rpc.call("ensureTheme");
          if (signal.aborted) return;
          await sdk.theme.set(picassoCodeThemeId);
        }
        if (!signal.aborted)
          setActive(
            appearance.themeId === picassoCodeThemeId ||
              appearance.themeId === legacyPicassoThemeId,
          );
      } catch {
        if (!signal.aborted) setActive(false);
      }
    }
    const unsubscribe = sdk.subscribe({
      event: "system:config-changed",
      callback: refreshTheme,
    });
    const unsubscribeConnection = sdk.subscribe({
      event: "realtime:connection",
      callback: ({ reconnected }) => {
        if (reconnected) void refreshTheme();
      },
    });
    void refreshTheme();
    return () => {
      unsubscribeConnection();
      request?.abort();
      unsubscribe();
    };
  }, [sdk, rpc]);

  useEffect(() => {
    if (!active || !paletteKey || pending > 0) return;
    if (appliedPalette.current === paletteKey) return;
    // Color inputs report every step of a drag; apply the last one.
    const timer = setTimeout(() => {
      appliedPalette.current = paletteKey;
      sdk.theme.set(picassoCodeThemeId).catch(() => {
        appliedPalette.current = undefined;
      });
    }, 150);
    return () => clearTimeout(timer);
  }, [active, paletteKey, pending, sdk]);
  useEffect(() => {
    let live = true;
    let version = 0;
    type Queued = {
      patch: PreferencesPatch;
      revision: number;
      done: Promise<boolean>;
    };
    let inFlight: Promise<boolean> | null = null;
    let queued: Queued | null = null;
    const idle = () => state.pending === 0 && queued === null;
    const load = async () => {
      if (!idle()) return;
      const revision = version;
      try {
        const prefs = preferencesSchema.parse(await rpc.call("get"));
        if (live && revision === version && idle())
          emit({
            prefs: mergePreferences(prefs, state.unsaved ?? {}),
            loaded: true,
            error: state.unsaved ? state.error : null,
          });
      } catch (error) {
        if (live && revision === version && idle())
          emit({ error: String(error) });
      }
    };
    void load();
    const send = async (patch: PreferencesPatch, revision: number) => {
      try {
        const prefs = await rpc.call("update", patch);
        if (!live) return true;
        const unsaved = withoutConfirmed(state.unsaved, patch);
        emit({
          unsaved,
          ...(revision === version
            ? { prefs: mergePreferences(prefs, unsaved ?? {}), loaded: true }
            : {}),
          error: unsaved ? state.error : null,
        });
        return true;
      } catch (error) {
        if (live)
          emit({
            unsaved: composePatches(state.unsaved, patch),
            error: `Could not save: ${String(error)}. Retry saving your changes.`,
          });
        return false;
      }
    };
    save = (patch) => {
      const checked = mergePreferences(state.prefs, patch);
      const revision = ++version;
      emit({ prefs: checked });
      if (queued) {
        queued.patch = composePatches(queued.patch, patch);
        queued.revision = revision;
        return queued.done;
      }
      const entry = { patch, revision } as Queued;
      entry.done = (inFlight ?? Promise.resolve()).then(() => {
        if (queued === entry) queued = null;
        if (!live) return false;
        emit({ pending: state.pending + 1 });
        inFlight = send(entry.patch, entry.revision).finally(() => {
          if (live) emit({ pending: Math.max(0, state.pending - 1) });
        });
        return inFlight;
      });
      queued = entry;
      return entry.done;
    };
    const retry = async (): Promise<boolean> => {
      // A newer queued edit must settle before retrying an older failed patch.
      if (!idle()) await (queued?.done ?? inFlight);
      if (!live) return false;
      if (!idle()) return retry();
      if (state.unsaved) return save(state.unsaved);
      // A reconnect can fail to read after the dashboard has already loaded.
      if (state.error) await load();
      return state.error === null;
    };
    retrySave = retry;
    reset = () => {
      const {
        themeVariant,
        lightVariant,
        darkVariant,
        themeAccents,
        themeGradients,
        themeFileLinkColors,
      } = state.prefs;
      void save({
        ...defaults,
        themeVariant,
        lightVariant,
        darkVariant,
        themeAccents,
        themeGradients,
        themeFileLinkColors,
        fileLinkColor:
          themeFileLinkColors[themeVariant] ??
          themeFileLinkDefault(themeVariant),
        ...Object.fromEntries(
          keptThemeSettings.map((key) => [key, state.prefs[key]]),
        ),
      });
    };
    const refresh = () => {
      if (idle()) void load();
    };
    refreshRemote = refresh;
    return () => {
      live = false;
      save = async () => false;
      retrySave = async () => false;
      reset = () => {};
      refreshRemote = () => {};
    };
  }, [rpc]);
  useEffect(() => {
    const was = previousConnection.current;
    previousConnection.current = connection;
    if (connection === "connected" && was !== "connected") refreshRemote();
  }, [connection]);
  useRealtime("changed", () => refreshRemote());
  return (
    <style>{`
    diffs-container {
      --diffs-bg: var(--background) !important;
      --diffs-dark-bg: var(--background) !important;
      --diffs-light-bg: var(--background) !important;
      background-color: var(--background);
    }
    .monaco-editor,
    .monaco-editor .monaco-editor-background,
    .monaco-editor .margin {
      background-color: var(--background) !important;
    }
    ${chatCodeThemeCss(theme)}
  `}</style>
  );
}
let refreshRemote = () => {};
const labels: Record<string, string> = {
  pele: "Pele",
  untitled: "Untitled UI",
  hugeicons: "Hugeicons",
  bb: "BB",
  reading: "Reading",
  wide: "Wide",
  full: "Full width",
  normal: "Normal",
  compact: "Compact",
  spacious: "Spacious",
  "extra-large": "Extra large",
  inline: "Inline",
  bubble: "Bubble",
  outlined: "Outlined",
  plain: "Plain",
  accent: "Accent bar",
  card: "Tinted card",
  italic: "Italic indent",
  bordered: "Bordered",
  striped: "Striped",
  minimal: "Minimal",
  grid: "Grid",
  header: "Header bar",
  bare: "Bare",
  gutter: "Gutter",
  filled: "Filled chip",
  tinted: "Tinted text",
  scale: "Size scale",
  rule: "Compact + rule",
  marker: "Accent marker",
  bullets: "Bullets",
  dashes: "Dashes",
  timeline: "Timeline",
  bar: "Side bar",
  line: "Line",
  dashed: "Dashed",
  dots: "Dots",
  flat: "Flat",
  floating: "Floating",
  hover: "Hover",
  click: "Click",
  small: "Small",
  large: "Large",
  spokes: "Spokes",
  "orbit-duo": "Orbit duo",
  petals: "Petals",
  morph: "Morph",
  atom: "Atom",
  "counter-rings": "Counter rings",
  radar: "Radar",
  matrix: "Matrix",
  snake: "Snake",
  native: "BB default",
  custom: "Custom color",
};
const previewTargets: Record<string, string> = {
  "Chat font": ".cp-preview-markdown",
  "Text size": ".cp-preview-markdown",
  "Line height": ".cp-preview-markdown",
  "Code font": "pre",
  "Code size": "pre",
  "Use custom colors": ".cp-preview",
  Background: ".cp-preview",
  Panels: ".cp-user",
  Text: ".cp-preview-markdown",
  "Accent color": "blockquote",
  Density: ".cp-preview-chat",
  "Accent border on scroll-to-latest button": ".cp-preview-scroll-latest",
  "Message style": ".cp-user",
  "Thumbnail size": ".cp-preview-images",
  "Image stacks": ".cp-preview-images",
  "Expand stacks on": ".cp-preview-images",
  "Spinner in chat": ".cp-loader-example",
  Loader: ".cp-loader-example",
  "Indicator size": ".cp-loader-example",
  "Smaller tool text": ".cp-tool-examples",
  "Row opacity": ".cp-tool-examples",
  "Wrap diff lines": ".cp-diff-example",
  "Polish tool rows on phones": ".cp-tool-examples[data-phone-example]",
  Blockquote: "blockquote",
  Table: "table",
  "Table rounding": "table",
  "Code block": "pre",
  "Inline code": "p code",
  Headings: "h1",
  Lists: "ul",
  Callouts: "[data-callout]",
  "Horizontal rule": "hr",
  "File link color": ".cp-example-files",
  "Mermaid renderer": ".cp-diagram-example",
  "Always show chat scrollbar": ".cp-scroll-state-examples",
  "Inactive opacity": ".cp-scroll-state-examples",
  "Active opacity": ".cp-scroll-state-examples",
};
function Row({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="cp-setting" data-preview-target={previewTargets[title]}>
      <div>
        <strong>{title}</strong>
        {description && <p>{description}</p>}
      </div>
      <div className="cp-setting-control">{children}</div>
    </div>
  );
}
function Choice({
  name,
  title,
  description,
  options,
  optionLabels,
}: {
  name: keyof Preferences;
  title: string;
  description?: string;
  options: readonly string[];
  optionLabels?: Record<string, string>;
}) {
  const { prefs } = useAppearance();
  return (
    <Row title={title} description={description}>
      <div className="cp-choices" role="group" aria-label={title}>
        {options.map((value) => (
          <button
            key={value}
            aria-pressed={prefs[name] === value}
            onClick={() => save({ [name]: value })}
          >
            {optionLabels?.[value] ?? labels[value] ?? value}
          </button>
        ))}
      </div>
    </Row>
  );
}
function Toggle({
  name,
  title,
  description,
  onChange,
}: {
  name: keyof Preferences;
  title: string;
  description?: string;
  onChange?: (checked: boolean) => void;
}) {
  const { prefs } = useAppearance();
  return (
    <Row title={title} description={description}>
      <button
        className="cp-switch"
        role="switch"
        aria-checked={Boolean(prefs[name])}
        aria-label={title}
        onClick={() => {
          const checked = !prefs[name];
          if (onChange) onChange(checked);
          else void save({ [name]: checked });
        }}
      >
        <span />
      </button>
    </Row>
  );
}
function Range({
  name,
  title,
  min,
  max,
  step = 1,
  percent = false,
}: {
  name: keyof Preferences;
  title: string;
  min: number;
  max: number;
  step?: number;
  percent?: boolean;
}) {
  const { prefs } = useAppearance();
  const value = Number(prefs[name]);
  return (
    <Row title={title}>
      <div className="cp-range">
        <input
          aria-label={title}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => save({ [name]: Number(e.target.value) })}
        />
        <output>{percent ? `${Math.round(value * 100)}%` : value}</output>
      </div>
    </Row>
  );
}
function Font({
  name,
  title,
}: {
  name: "font" | "codeFont" | "terminalFont";
  title: string;
}) {
  const { prefs } = useAppearance();
  return (
    <Row
      title={title}
      description="Use an installed font, or leave blank for the default."
    >
      <input
        aria-label={title}
        className="cp-font"
        value={prefs[name]}
        maxLength={100}
        placeholder="System default"
        onChange={(e) => {
          if (/^[\p{L}\p{N} ,_-]*$/u.test(e.target.value))
            save({ [name]: e.target.value });
        }}
      />
    </Row>
  );
}
const longPrompt = [
  "Move authentication into middleware.",
  "Read the current request handler.",
  "Check token expiry before each request.",
  "Keep public routes available.",
  "Use a shared authentication guard.",
  "Remove duplicate route checks.",
  "Add a test for an expired token.",
  "Add a test for a missing token.",
  "Keep the existing checks green.",
  "Summarize the changed files.",
].join("  \n");
const landscapeImage =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><path fill="#a6c0ca" d="M0 0h800v600H0z"/><path fill="#426e76" d="M0 600 340 120 800 600z"/><path fill="#244c56" d="m180 600 430-380 190 380z"/></svg>',
  );
const landscapeImageTwo = landscapeImage
  .replaceAll("a6c0ca", "dacbbb")
  .replaceAll("426e76", "9b8a80")
  .replaceAll("244c56", "464451");
function FileLinkExample() {
  return (
    <p className="cp-example-files">
      Open{" "}
      <a
        data-cp-file-link=""
        href="file:///workspace/src/middleware.ts#L12"
        onClick={(event) => event.preventDefault()}
      >
        <code>src/middleware.ts:12</code>
      </a>
      , or follow a{" "}
      <a href="https://example.com" onClick={(event) => event.preventDefault()}>
        web link
      </a>
      .
    </p>
  );
}
const diffSample =
  "diff --git a/src/middleware.ts b/src/middleware.ts\n--- a/src/middleware.ts\n+++ b/src/middleware.ts\n@@ -1 +1 @@\n-return handle(request);\n+return requireAuth(request, { refreshExpiredTokens: true, allowPublicRoutes: true, validateAuthorizationHeader: true });\n";
function ToolExamples({
  grouped,
  wrap,
  showDiff,
}: {
  grouped: boolean;
  wrap: boolean;
  showDiff: boolean;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = (
    <>
      {[
        ["read", "Read", "src/middleware.ts"],
        ["edit", "Edited", "src/routes.ts"],
        ["test", "Ran", "npm test"],
      ].map(([id, verb, detail]) => (
        <div key={id} className="group/timeline-row cp-tool-example">
          <button
            type="button"
            aria-expanded={open === id}
            onClick={() => setOpen(open === id ? null : id)}
          >
            <Icon
              name={id === "test" ? "Terminal" : "FileText"}
              className="cp-example-icon"
            />
            <span className="text-sm">
              {verb} <strong>{detail}</strong>
            </span>
            <span aria-hidden="true">{open === id ? "⌄" : "›"}</span>
          </button>
          {open === id && (
            <pre>
              {id === "test"
                ? "✓ 24 tests passed"
                : id === "edit"
                  ? "Removed duplicate token checks."
                  : "Read 48 lines from middleware.ts."}
            </pre>
          )}
        </div>
      ))}
    </>
  );
  return (
    <div className="cp-tool-examples" data-phone-example="">
      {grouped ? (
        <details open={showDiff}>
          <summary>Edited 1 file, read 1 file and ran 1 command</summary>
          {rows}
        </details>
      ) : (
        rows
      )}
      {showDiff && (
        <div className="cp-diff-example">
          <p>File diff · a long line to preview wrapping</p>
          <Diff
            patch={diffSample}
            path="src/middleware.ts"
            overflow={wrap ? "wrap" : "scroll"}
          />
        </div>
      )}
    </div>
  );
}
const sample = `# A little more room to think\n\n## A quieter conversation\nThe tools stay close, and the answer takes the lead. Use \`requireAuth\` once, at the edge of the app.\n\n> Good defaults leave space for the work.\n\n- Move authentication into middleware\n- Keep the route handlers small\n- Run the checks\n\n---\n\n| File | Change | Status |\n| --- | --- | --- |\n| middleware.ts | +28 | Ready |\n| routes.ts | −12 | Ready |\n\n\`\`\`typescript\nexport function requireAuth(request: Request) {\n  const token = request.headers.get("authorization");\n  return verifyToken(token);\n}\n\`\`\`\n`;
const diagramSample = "flowchart LR\n  Prompt --> Tools\n  Tools --> Answer";
function OriginalDiagramPreview() {
  return <Markdown content={"```mermaid\n" + diagramSample + "\n```"} />;
}
const chatCodeSample = [
  "```typescript",
  "// Read the bearer token from the request.",
  "export function requireAuth(request: Request) {",
  '  const authorization = request.headers.get("authorization");',
  '  return verifyToken(authorization?.replace("Bearer ", ""));',
  "}",
  "```",
].join("\n");

function CodeThemePreview() {
  const { mode } = useCodeTheme();
  return (
    <aside className="cp-preview-column" data-cp-code-preview="">
      <div className="cp-preview-toolbar">
        <span>Code preview</span>
        <span>{mode === "dark" ? "Dark mode" : "Light mode"}</span>
      </div>
      <div className="cp-preview cp-code-theme-preview">
        <section>
          <h2>Diff</h2>
          <Diff patch={diffSample} path="src/middleware.ts" overflow="wrap" />
        </section>
        <section>
          <h2>Chat</h2>
          <Markdown content={chatCodeSample} />
        </section>
      </div>
    </aside>
  );
}

function Preview({
  page,
  target,
  grouped,
}: {
  page: string;
  target: string | null;
  grouped: boolean;
}) {
  const { prefs } = useAppearance();
  const [phone, setPhone] = useState(false);
  const [images, setImages] = useState(false);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const column = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!target) return;
    const element = column.current?.querySelector<HTMLElement>(target);
    if (!element || !column.current) return;
    const bounds = column.current.getBoundingClientRect(),
      rect = element.getBoundingClientRect();
    if (rect.top < bounds.top + 60 || rect.bottom > bounds.bottom)
      column.current.scrollTop += rect.top - bounds.top - 70;
  }, [target, phone]);
  useEffect(() => setImages(false), [prefs.imageStacks, prefs.stackTrigger]);
  useEffect(() => {
    if (target?.includes("[data-phone-example]")) setPhone(true);
  }, [target]);
  useLayoutEffect(() => {
    if (column.current) column.current.scrollTop = 0;
  }, [page, prefs.themeVariant]);
  if (page === "Sidebar") {
    return (
      <aside className="cp-preview-column" ref={column}>
        <div className="cp-preview-toolbar">
          <span>
            Preview <small>● Live</small>
          </span>
        </div>
        <div className="cp-preview" data-cp-preview="">
          <style>
            {chatCss({ ...prefs, enabled: true }, "[data-cp-preview]")}
          </style>
          <div className="cp-preview-sidebar-row">
            {prefs.sidebarSpinner && prefs.sidebarLoader !== "bb" ? (
              <span
                className="cp-sidebar-spinner"
                aria-label="Working thread preview"
                role="img"
              >
                {Array.from({ length: 6 }, (_, i) => (
                  <i key={i} aria-hidden="true" />
                ))}
              </span>
            ) : (
              <Icon
                name="Loading"
                className="size-3.5 animate-spin motion-reduce:animate-none"
                aria-label="Working thread preview"
              />
            )}
            <span>Refactor authentication</span>
          </div>
        </div>
      </aside>
    );
  }
  const previewPrefs =
    phone && !prefs.phoneRows
      ? { ...prefs, compactTools: false, toolStrength: 1 }
      : prefs;
  return (
    <aside className="cp-preview-column" ref={column}>
      <div className="cp-preview-toolbar">
        <span>
          Preview <small>● Live</small>
        </span>
        <div className="cp-choices">
          <button aria-pressed={!phone} onClick={() => setPhone(false)}>
            Desktop
          </button>
          <button aria-pressed={phone} onClick={() => setPhone(true)}>
            Phone
          </button>
        </div>
      </div>
      <div
        className={`cp-preview ${phone ? "cp-phone" : ""}`}
        data-cp-preview=""
        style={
          {
            fontSize: prefs.fontSize,
            "--cp-preview-tool-line-height": "1.45",
            "--cp-preview-secondary-size": "0.8em",
            "--cp-preview-tool-size": `${(prefs.fontSize * (previewPrefs.compactTools ? 12 : 14)) / defaults.fontSize}px`,
          } as CSSProperties
        }
      >
        <style>
          {chatCss({ ...previewPrefs, enabled: true }, "[data-cp-preview]")}
        </style>
        <header>
          Refactor authentication <span>bb / chat</span>
        </header>
        <div className="cp-preview-chat">
          {page === "Scrollbar" && (
            <div
              className="cp-scroll-state-examples"
              aria-label="Scrollbar opacity examples"
            >
              <div>
                <i>
                  <b style={{ opacity: prefs.inactiveScrollbarOpacity }} />
                </i>
                <span>
                  Inactive · {Math.round(prefs.inactiveScrollbarOpacity * 100)}%
                </span>
              </div>
              <div>
                <i>
                  <b style={{ opacity: prefs.activeScrollbarOpacity }} />
                </i>
                <span>
                  Active · {Math.round(prefs.activeScrollbarOpacity * 100)}%
                </span>
              </div>
            </div>
          )}
          <>
            <div className="cp-user">
              {page === "Chat" ? (
                <>
                  <div
                    className="cp-preview-prompt"
                    data-image-gallery-clipped={promptExpanded ? undefined : ""}
                  >
                    <Markdown content={longPrompt} />
                  </div>
                  <div className="cp-preview-prompt-actions">
                    <button
                      type="button"
                      onClick={() => setPromptExpanded(!promptExpanded)}
                      aria-expanded={promptExpanded}
                    >
                      {promptExpanded ? "Show less" : "Show more"}
                    </button>
                  </div>
                </>
              ) : (
                <Markdown content="Move auth into middleware and keep the checks green." />
              )}
            </div>
            <ToolExamples
              grouped={page === "Steps" ? grouped : true}
              wrap={prefs.wrapDiffs}
              showDiff={page === "Steps"}
            />
            <div className="cp-preview-markdown">
              <Markdown
                content={
                  ["Chat", "Steps", "Scrollbar"].includes(page)
                    ? "Done. Authentication now lives in `requireAuth` and all 24 checks pass."
                    : sample
                }
              />
              <FileLinkExample />
              <aside data-callout="note">
                Note: public routes can opt out with skipAuth.
              </aside>
              {page === "Rich text" && (
                <>
                  <aside data-callout="warning">
                    Warning: rotate the session secret before deploying.
                  </aside>
                  <aside data-callout="caution">
                    Caution: dropping the sessions table signs everyone out.
                  </aside>
                </>
              )}
              {page === "Rich text" && (
                <div className="cp-diagram-example">
                  <Diagram
                    code={diagramSample}
                    status="closed"
                    Original={OriginalDiagramPreview}
                  />
                </div>
              )}
            </div>
            {page === "Chat" && (
              <>
                <div
                  className={`cp-preview-images ${prefs.imageStacks && !images ? "cp-preview-stacked" : ""}`}
                  onMouseEnter={() => {
                    if (prefs.imageStacks && prefs.stackTrigger === "hover")
                      setImages(true);
                  }}
                  onMouseLeave={() => {
                    if (prefs.imageStacks && prefs.stackTrigger === "hover")
                      setImages(false);
                  }}
                  onClick={() => setImages(!images)}
                  role="button"
                  tabIndex={0}
                  aria-label="Toggle preview image stack"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") setImages(!images);
                  }}
                >
                  <img
                    className="cp-preview-image"
                    src={landscapeImage}
                    alt="Mountain landscape example"
                  />
                  <img
                    className="cp-preview-image"
                    src={landscapeImageTwo}
                    alt="Second landscape example"
                  />
                  {prefs.imageStacks && !images && (
                    <span className="cp-stack-count" aria-label="1 more image">
                      +1
                    </span>
                  )}
                </div>
                <p className="cp-loader-example">
                  {prefs.chatSpinner && (
                    <>
                      <span className="cp-loader">
                        {Array.from({ length: 6 }, (_, i) => (
                          <i key={i} aria-hidden="true" />
                        ))}
                      </span>{" "}
                    </>
                  )}
                  <span className="cp-muted">Working on the next step…</span>
                </p>
              </>
            )}
            {page === "Chat" && (
              <button
                type="button"
                className="cp-preview-scroll-latest"
                aria-label="Scroll to latest event"
                onClick={() =>
                  column.current?.scrollTo({ top: column.current.scrollHeight })
                }
              >
                <Icon name="ArrowDown" className="size-4" aria-hidden />
              </button>
            )}
            <div className="cp-preview-composer">
              Message your agent…
              <div>
                <span>＋</span>
                <span>6.1-Sol</span>
                <span>↑</span>
              </div>
            </div>
          </>
        </div>
      </div>
      <p className="cp-preview-note">
        A sample conversation. Your choices also apply to BB chat.
      </p>
    </aside>
  );
}
function contrastReport(prefs: Preferences) {
  const variant = themeVariants[prefs.themeVariant];
  // Without custom colors, measure the selected variant's own palette.
  const colors = prefs.customColors
    ? prefs
    : {
        backgroundColor: variant.backgroundColor,
        textColor: variant.textColor,
        accentColor: prefs.themeAccents[prefs.themeVariant] ?? variant.accent,
      };
  const fileLink = prefs.customColors
    ? prefs.fileLinkColor
    : (prefs.themeFileLinkColors[prefs.themeVariant] ??
      readTokenColor(
        "--file-accent",
        themeFileLinkDefault(prefs.themeVariant),
      ));
  const items = (
    [
      ["Text", colors.textColor, 4.5],
      ["Accent", colors.accentColor, 3],
      ...(fileLink ? ([["File link", fileLink, 4.5]] as const) : []),
    ] as const
  ).map(([title, color, minimum]) => {
    const ratio = contrastRatio(colors.backgroundColor, color);
    return { title, color, minimum, ratio, pass: ratio >= minimum };
  });
  return { background: colors.backgroundColor, items };
}
function Contrasts() {
  const { prefs } = useAppearance();
  const { items } = contrastReport(prefs);
  return (
    <p className="cp-contrasts" role="status">
      <span className="cp-contrasts-label">Contrast</span>
      {items.map(({ title, color, minimum, ratio, pass }) => (
        <span
          key={title}
          className={pass ? undefined : "cp-contrast-low"}
          title={pass ? "Passes WCAG AA" : `Below WCAG AA (${minimum}:1)`}
        >
          <span className="cp-contrast-swatch" style={{ background: color }} />
          {title} {ratio.toFixed(1)}:1{pass ? "" : " ⚠︎"}
        </span>
      ))}
    </p>
  );
}
function GradientIntensity() {
  const { prefs } = useAppearance();
  const { themeVariant, themeGradientIntensity } = prefs;
  const value =
    themeGradientIntensity[themeVariant] ?? defaultGradientIntensity;
  // Saved for the edited palette; 85% is its original strength.
  return (
    <Row title="Intensity">
      <div className="cp-range">
        <input
          aria-label="Gradient intensity"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={value}
          onChange={(e) => {
            const next = Number(e.target.value);
            void save({
              themeGradientIntensity: {
                [themeVariant]: next === defaultGradientIntensity ? null : next,
              },
            });
          }}
        />
        <output>{Math.round(value * 100)}%</output>
      </div>
    </Row>
  );
}
function SurfacesAndLines() {
  return (
    <>
      <h2>Surfaces & lines</h2>
      <Choice
        name="surfaceDepth"
        title="Surfaces"
        description="Sidebar, menus, cards, code blocks and hover states. Picasso palette uses each palette’s own colors; BB derived mixes them from text and background."
        options={["flat", "subtle", "strong"]}
        optionLabels={{
          flat: "Picasso palette",
          subtle: "BB derived",
          strong: "BB derived – strong",
        }}
      />
      <Choice
        name="lineStrength"
        title="Lines"
        description="Borders, separators and input outlines."
        options={["flat", "soft", "normal", "strong"]}
        optionLabels={{
          flat: "Picasso palette",
          soft: "BB soft",
          normal: "BB derived",
          strong: "BB strong",
        }}
      />
    </>
  );
}
type OptionalColorKey =
  | "sidebarColor"
  | "raisedColor"
  | "lineColor"
  | "successColor"
  | "warningColor"
  | "dangerColor"
  | "mergedColor";
// Cleared when the edited palette changes, like the other custom colors.
const clearedOverrides: Record<OptionalColorKey, ""> = {
  sidebarColor: "",
  raisedColor: "",
  lineColor: "",
  successColor: "",
  warningColor: "",
  dangerColor: "",
  mergedColor: "",
};
function OptionalColor({
  name,
  title,
  token,
  description,
}: {
  name: OptionalColorKey;
  title: string;
  token: string;
  description?: string;
}) {
  const { prefs } = useAppearance();
  const value = prefs[name];
  // "Auto" shows what the theme paints now, so the picker starts there.
  const current = value || readTokenColor(token, "#808080");
  return (
    <Row title={title} description={description}>
      <input
        aria-label={`${title} color`}
        type="color"
        value={current}
        onChange={(e) => void save({ [name]: e.target.value })}
      />
      <code>{value || "auto"}</code>
      {value && (
        <button type="button" onClick={() => void save({ [name]: "" })}>
          Use palette
        </button>
      )}
    </Row>
  );
}
function variantColors(prefs: Preferences, variant: ThemeVariant) {
  const { backgroundColor, panelColor, textColor, accent } =
    themeVariants[variant];
  return {
    backgroundColor,
    panelColor,
    textColor,
    accentColor: prefs.themeAccents[variant] ?? accent,
  };
}
function CustomColors() {
  const { prefs } = useAppearance();
  const { themeVariant, themeAccents, themeFileLinkColors } = prefs;
  const themeDefaults = {
    accentColor: themeVariants[themeVariant].accent,
    fileLinkColor: themeFileLinkDefault(themeVariant),
  };
  const remembered = {
    accentColor: themeAccents[themeVariant],
    fileLinkColor: themeFileLinkColors[themeVariant],
  };
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  // Accent and file link edits are remembered for the current theme variant.
  const saveThemeColor = (
    key: "accentColor" | "fileLinkColor",
    value: string,
  ) => {
    const record =
      key === "accentColor" ? "themeAccents" : "themeFileLinkColors";
    return save({
      [key]: value,
      [record]: {
        [themeVariant]: same(value, themeDefaults[key]) ? null : value,
      },
      ...(key === "fileLinkColor" ? { fileLinkStyle: "custom" as const } : {}),
    });
  };
  return (
    <>
      <h2>Custom colors · {themeVariants[themeVariant].name}</h2>
      <Toggle
        name="customColors"
        title="Use custom colors"
        description="Start from the active theme’s colors and adjust them."
        onChange={(customColors) =>
          void save(
            customColors
              ? { customColors, ...variantColors(prefs, themeVariant) }
              : { customColors },
          )
        }
      />
      {prefs.customColors && (
        <>
          <div className="cp-colors">
            {(
              [
                ["backgroundColor", "Background"],
                ["panelColor", "Panels"],
                ["textColor", "Text"],
                ["accentColor", "Accent color"],
                ["fileLinkColor", "File link color"],
              ] as const
            ).map(([key, title]) => (
              <Row key={key} title={title}>
                <input
                  aria-label={
                    title.endsWith("color") ? title : title + " color"
                  }
                  type="color"
                  value={prefs[key]}
                  onChange={(e) =>
                    key === "accentColor" || key === "fileLinkColor"
                      ? saveThemeColor(key, e.target.value)
                      : save({ [key]: e.target.value })
                  }
                />
                <code>{prefs[key]}</code>
                {(key === "accentColor" || key === "fileLinkColor") &&
                  (remembered[key] ||
                    !same(prefs[key], themeDefaults[key])) && (
                    <button
                      type="button"
                      onClick={() =>
                        void saveThemeColor(key, themeDefaults[key])
                      }
                    >
                      Reset to theme default
                    </button>
                  )}
              </Row>
            ))}
          </div>
          <h3>Surfaces</h3>
          <div className="cp-colors">
            <OptionalColor
              name="sidebarColor"
              title="Sidebar"
              token="--sidebar"
            />
            <OptionalColor
              name="raisedColor"
              title="Menus & cards"
              token="--popover"
            />
            <OptionalColor
              name="lineColor"
              title="Lines"
              token="--border"
              description="Borders and separators; seams and inputs are mixed from it."
            />
          </div>
          <h3>Status</h3>
          <div className="cp-colors">
            <OptionalColor
              name="successColor"
              title="Success"
              token="--success"
            />
            <OptionalColor
              name="warningColor"
              title="Warning"
              token="--warning"
            />
            <OptionalColor
              name="dangerColor"
              title="Danger"
              token="--destructive"
            />
            <OptionalColor
              name="mergedColor"
              title="PR merged"
              token="--pr-merged"
            />
            <p className="cp-muted">
              Text versions of these colors are adjusted automatically to stay
              readable (4.5:1) on the background.
            </p>
          </div>
        </>
      )}
    </>
  );
}
function Typography() {
  return (
    <>
      <Font name="font" title="Chat font" />
      <Range name="fontSize" title="Text size" min={12} max={22} />
      <Range
        name="lineHeight"
        title="Line height"
        min={1.3}
        max={2}
        step={0.05}
      />
      <Font name="codeFont" title="Code font" />
      <Range name="codeSize" title="Code size" min={10} max={20} />
      <h2>Across BB</h2>
      <Toggle
        name="appFonts"
        title="Use these fonts across BB"
        description="Apply the chat and code fonts to the whole app — sidebar, menus, diffs and file previews — not only chat. Sizes stay chat-only."
      />
      <Font name="terminalFont" title="Terminal font" />
    </>
  );
}
function Steps({ onGrouping }: { onGrouping: (grouped: boolean) => void }) {
  const sdk = useSdk();
  const [message, setMessage] = useState("");
  return (
    <>
      <h2>Completed turns</h2>
      <p className="cp-muted">
        Use BB’s own turn grouping to fold thoughts and tools together. Existing
        expand buttons, errors and tool details stay available.
      </p>
      <div className="cp-choices" data-preview-target=".cp-tool-examples">
        {["collapse", "flat"].map((mode) => (
          <button
            key={mode}
            onClick={async () => {
              try {
                const providers = await sdk.providers.list();
                const config = await sdk.system.config();
                await sdk.system.updateGeneralSettings({
                  ...config.generalSettings,
                  providerCompletedTurnDisplay: {
                    ...config.generalSettings.providerCompletedTurnDisplay,
                    ...Object.fromEntries(
                      providers.map((p) => [p.id, mode as "collapse" | "flat"]),
                    ),
                  },
                });
                onGrouping(mode === "collapse");
                setMessage(
                  mode === "collapse"
                    ? "Completed turns grouped."
                    : "Completed turns expanded.",
                );
              } catch (e) {
                setMessage(String(e));
              }
            }}
          >
            {mode === "collapse"
              ? "Group completed turns"
              : "Show individual steps"}
          </button>
        ))}
      </div>
      <p role="status">{message}</p>
      <h2>Tool calls</h2>
      <Toggle
        name="compactTools"
        title="Smaller tool text"
        description="Use 12px labels instead of BB’s 14px tool text. BB already renders tool headers as single rows."
      />
      <Range
        name="toolStrength"
        title="Row opacity"
        min={0.35}
        max={1}
        step={0.05}
        percent
      />
      <Toggle
        name="wrapDiffs"
        title="Wrap diff lines"
        description="Wrap text in timeline diffs to fit the available width."
      />
      <h2>Phones</h2>
      <Toggle
        name="phoneRows"
        title="Polish tool rows on phones"
        description="Apply tool row styling below 720px."
      />
      <p className="cp-muted">
        BB keeps its own image viewer, diagrams, permission cards and turn
        summaries.
      </p>
    </>
  );
}
function Dashboard() {
  const current = useAppearance();
  const [page, setPage] = useState("Themes");
  const [previewTarget, setPreviewTarget] = useState<string | null>(null);
  const [previewGrouped, setPreviewGrouped] = useState(true);
  const pages = [
    ["Themes", "◈"],
    ["Code Themes", "</>"],
    ["Typography", "Aa"],
    [
      "Chat",
      <Icon
        name="MessageSquare"
        style={{ width: 16, height: 16, display: "inline-block" }}
      />,
    ],
    [
      "Sidebar",
      <Icon
        name="PanelLeft"
        style={{ width: 16, height: 16, display: "inline-block" }}
      />,
    ],
    ["Steps", "⌘"],
    ["Rich text", "T"],
    ["Scrollbar", "↕"],
  ] as const;
  return (
    <div
      className="cp-dashboard"
      data-bb-plugin="picasso"
      data-bb-plugin-root="picasso"
    >
      <div className="cp-layout">
        <nav className="cp-nav" aria-label="Picasso settings">
          <div className="cp-mark">
            <Icon name="picasso/color-swatch" className="cp-brand-icon" />
            <div className="cp-mark-text">
              <strong className="cp-brand-name">Picasso</strong>
              <span>When I haven't any blue I use red.</span>
            </div>
          </div>
          {pages.map(([item, icon]) => (
            <button
              key={item}
              aria-current={page === item ? "page" : undefined}
              onClick={() => {
                setPreviewTarget(null);
                setPage(item);
              }}
            >
              <span aria-hidden="true">{icon}</span>
              {item}
            </button>
          ))}
          <div className="cp-nav-bottom">
            <p>Changes save across your BB windows.</p>
          </div>
        </nav>
        <main className="cp-main">
          <header className="cp-page-heading">
            <div>
              <h1>{page}</h1>
              <p>
                {
                  (
                    {
                      Typography:
                        "Adjust chat and code fonts, sizes and line height.",
                      Themes: "Choose and customize a palette for BB.",
                      "Code Themes":
                        "Choose syntax colors for diffs, files and chat.",
                      Chat: "Agent replies, your messages, images and working indicator.",
                      Sidebar:
                        "Choose how working threads appear in the sidebar.",
                      Steps: "Keep the work visible and the noise down.",
                      "Rich text": "One style for every part of the answer.",
                      Scrollbar: "Keep your place in the conversation.",
                    } as Record<string, string>
                  )[page]
                }
              </p>
            </div>
            {page !== "Themes" && page !== "Code Themes" && (
              <div className="cp-save">
                <span role="status">
                  {current.pending
                    ? "Saving…"
                    : current.loaded
                      ? current.unsaved
                        ? "Changes not saved"
                        : "✓ Saved automatically"
                      : "Loading…"}
                </span>
                <button onClick={() => reset()} disabled={!current.loaded}>
                  Restore defaults
                </button>
              </div>
            )}
          </header>
          {page !== "Themes" && page !== "Code Themes" && current.error && (
            <div className="cp-error" role="alert">
              {current.error}
              <button
                onClick={() =>
                  current.loaded ? void retrySave() : refreshRemote()
                }
              >
                {current.loaded ? "Retry saving" : "Retry loading"}
              </button>
            </div>
          )}
          <div className="cp-workbench">
            <section
              className="cp-controls"
              onFocusCapture={(event) => {
                const target = (event.target as Element).closest<HTMLElement>(
                  "[data-preview-target]",
                )?.dataset.previewTarget;
                if (target) setPreviewTarget(target);
              }}
              onClickCapture={(event) => {
                const target = (event.target as Element).closest<HTMLElement>(
                  "[data-preview-target]",
                )?.dataset.previewTarget;
                if (target) setPreviewTarget(target);
              }}
            >
              {page === "Themes" && (
                <ThemePicker
                  header={
                    <div className="cp-setting-group">
                      <Toggle name="themeGradients" title="Chat gradients" />
                      {current.prefs.themeGradients && <GradientIntensity />}
                    </div>
                  }
                  variant={current.prefs.themeVariant}
                  lightVariant={current.prefs.lightVariant}
                  darkVariant={current.prefs.darkVariant}
                  loaded={current.loaded}
                  preferenceError={current.error}
                  onSelect={async (themeVariant) => {
                    if (state.unsaved && !(await retrySave())) return false;
                    const prefs = state.prefs;
                    const slot =
                      themeVariants[themeVariant].mode === "Light"
                        ? { lightVariant: themeVariant }
                        : { darkVariant: themeVariant };
                    const fileLink =
                      themeVariant !== prefs.themeVariant
                        ? {
                            fileLinkColor:
                              prefs.themeFileLinkColors[themeVariant] ??
                              themeFileLinkDefault(themeVariant),
                          }
                        : {};
                    if (
                      !prefs.customColors ||
                      themeVariant === prefs.themeVariant
                    )
                      return save({ themeVariant, ...slot, ...fileLink });

                    const { backgroundColor, panelColor, textColor, accent } =
                      themeVariants[themeVariant];
                    return save({
                      themeVariant,
                      ...slot,
                      ...fileLink,
                      ...clearedOverrides,
                      backgroundColor,
                      panelColor,
                      textColor,
                      accentColor: prefs.themeAccents[themeVariant] ?? accent,
                    });
                  }}
                  onRetry={() => {
                    if (!current.loaded) {
                      refreshRemote();
                      return;
                    }
                    void retrySave();
                  }}
                >
                  <SurfacesAndLines />
                  <Contrasts />
                  <CustomColors />
                </ThemePicker>
              )}
              {page === "Code Themes" && <CodeThemePicker />}
              <fieldset
                disabled={!current.loaded}
                hidden={page === "Themes" || page === "Code Themes"}
              >
                {page === "Themes" || page === "Code Themes" ? null : page ===
                  "Typography" ? (
                  <Typography />
                ) : page === "Chat" ? (
                  <>
                    <h2>Spacing</h2>
                    <Choice
                      name="density"
                      title="Density"
                      description="Vertical space between replies, prompts and step rows."
                      options={["compact", "normal", "spacious"]}
                    />
                    <h2>Navigation</h2>
                    <Toggle
                      name="accentScrollToLatestBorder"
                      title="Accent border on scroll-to-latest button"
                    />
                    <h2>Your messages</h2>
                    <Choice
                      name="userStyle"
                      title="Message style"
                      options={["bubble", "outlined", "plain"]}
                    />
                    <h2>Images</h2>
                    <Choice
                      name="imageSize"
                      title="Thumbnail size"
                      options={["small", "large", "extra-large", "inline"]}
                    />
                    <Toggle
                      name="imageStacks"
                      title="Image stacks"
                      description="Stack adjacent images in the same paragraph. Click to open BB’s image viewer."
                    />
                    <Choice
                      name="stackTrigger"
                      title="Expand stacks on"
                      options={["hover", "click"]}
                    />
                    <h2>Working indicator</h2>
                    <Toggle name="chatSpinner" title="Spinner in chat" />
                    <Choice
                      name="loader"
                      title="Loader"
                      options={loaderOptions}
                    />
                    <Range
                      name="loaderSize"
                      title="Indicator size"
                      min={14}
                      max={24}
                    />
                  </>
                ) : page === "Sidebar" ? (
                  <>
                    <h2>Surface</h2>
                    <Choice
                      name="sidebarSurface"
                      title="Sidebar background"
                      description="Auto follows the Surfaces setting in Themes."
                      options={["auto", "canvas", "panel"]}
                      optionLabels={{
                        auto: "Auto",
                        canvas: "Same as chat",
                        panel: "Panels color",
                      }}
                    />
                    <h2>Working threads</h2>
                    <Toggle name="sidebarSpinner" title="Spinner in sidebar" />
                    <Choice
                      name="sidebarLoader"
                      title="Sidebar loader"
                      options={sidebarLoaderOptions}
                    />
                  </>
                ) : page === "Steps" ? (
                  <Steps onGrouping={setPreviewGrouped} />
                ) : page === "Scrollbar" ? (
                  <>
                    <h2>Chat scrollbar</h2>
                    <Toggle
                      name="alwaysScrollbar"
                      title="Always show chat scrollbar"
                      description="Keep a draggable scrollbar visible when the chat or file preview overflows, including on macOS."
                    />
                    <Range
                      name="inactiveScrollbarOpacity"
                      title="Inactive opacity"
                      min={0}
                      max={1}
                      step={0.05}
                      percent
                    />
                    <Range
                      name="activeScrollbarOpacity"
                      title="Active opacity"
                      min={0}
                      max={1}
                      step={0.05}
                      percent
                    />
                    <p className="cp-muted">
                      Active opacity applies when you hover over the scrollbar,
                      focus it with the keyboard or drag it. Inactive opacity
                      applies the rest of the time. Set 0% to hide the thumb in
                      either state.
                    </p>
                    <p className="cp-muted">
                      The rail supports dragging, track clicks, arrow keys, Page
                      Up/Down, Home and End.
                    </p>
                  </>
                ) : (
                  <>
                    <h2>Markdown styles</h2>
                    <Choice
                      name="headings"
                      title="Headings"
                      options={["scale", "rule", "marker"]}
                    />
                    <Choice
                      name="inlineCode"
                      title="Inline code"
                      options={["filled", "tinted", "outlined"]}
                    />
                    <Choice
                      name="quote"
                      title="Blockquote"
                      options={["accent", "card", "italic"]}
                    />
                    <Choice
                      name="lists"
                      title="Lists"
                      options={["bullets", "dashes", "timeline"]}
                    />
                    <Choice
                      name="rule"
                      title="Horizontal rule"
                      options={["line", "dashed", "dots"]}
                    />
                    <Choice
                      name="table"
                      title="Table"
                      options={["bordered", "striped", "minimal", "grid"]}
                    />
                    <Range
                      name="tableRadius"
                      title="Table rounding"
                      min={0}
                      max={24}
                      step={2}
                    />
                    <Choice
                      name="codeBlock"
                      title="Code block"
                      options={["header", "bare", "gutter"]}
                    />
                    <Choice
                      name="callouts"
                      title="Callouts"
                      options={["card", "bar", "inline"]}
                    />
                    <h2>Diagrams</h2>
                    <Choice
                      name="diagrams"
                      title="Mermaid renderer"
                      description="Use BB’s diagram controls, or Pele’s layout with your theme colors. Unsupported Pele diagrams fall back to BB."
                      options={["bb", "pele"]}
                    />
                  </>
                )}
              </fieldset>
            </section>
            {page === "Code Themes" ? (
              <CodeThemePreview />
            ) : (
              <Preview
                page={page}
                target={previewTarget}
                grouped={previewGrouped}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
function Diagram({
  code,
  status,
  Original,
}: Pick<ExperimentalCodeFenceRendererProps, "code" | "status" | "Original">) {
  const { prefs } = useAppearance();
  const rpc = useRpc<typeof rpcContract>();
  const usePele = prefs.enabled && prefs.diagrams === "pele";
  const frame = useRef<HTMLDivElement>(null);
  const [result, setResult] = useState<{
    svg: string;
    width: number;
    height: number;
  } | null>(null);
  const [colors, setColors] = useState("");
  useEffect(() => {
    let live = true;
    setResult(null);
    if (usePele && status === "closed" && code.length <= 20000)
      void rpc.call("diagram", { source: code }).then(
        (value) => {
          if (live) setResult(value);
        },
        () => {},
      );
    return () => {
      live = false;
    };
  }, [rpc, code, status, usePele]);
  useEffect(() => {
    if (!usePele || !result) return;
    const read = () => {
      const css = getComputedStyle(document.documentElement);
      const keys = [
        "background",
        "foreground",
        "muted-foreground",
        "border",
        "surface-recessed",
        "primary",
      ];
      setColors(
        keys.map((key) => css.getPropertyValue("--" + key).trim()).join("|"),
      );
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true });
    observer.observe(document.head, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [usePele, result]);
  if (!result || !usePele || !colors) return <Original />;
  const [bg, fg, muted, border, surface, accent] = colors.split("|");
  // All content executes in an empty sandbox; external resources and scripts are blocked.
  const doc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{margin:0;background:${bg};color:${fg};display:grid;place-items:center}svg{max-width:100%;height:auto;--pele-bg:${bg};--pele-fg:${fg};--pele-muted:${muted};--pele-line:${fg};--pele-border:${border};--pele-surface:${surface};--pele-surface-alt:${surface};--pele-accent:${accent};--pele-series-1:${accent}}</style>${result.svg}`;
  return (
    <div className="cp-diagram" ref={frame}>
      <div className="cp-diagram-toolbar">
        <span>Pele</span>
        <button
          onClick={() =>
            void frame.current?.requestFullscreen().catch(() => {})
          }
        >
          Full screen
        </button>
      </div>
      <iframe
        title="Mermaid diagram rendered by Pele"
        sandbox=""
        srcDoc={doc}
        style={{
          width: "100%",
          height: Math.min(600, Math.max(140, result.height + 20)),
          border: 0,
        }}
      />
      <details>
        <summary>Diagram source</summary>
        <pre>{code}</pre>
      </details>
    </div>
  );
}
// BB 0.50.1 marks split panes with data-split-pane-id. data-thread-window
// is only a boundary (its value is empty); the public SDK supplies the ids.
const splitPaneSelector = "[data-split-pane-id]";
const focusedPaneSelector = `${splitPaneSelector}[data-focused="true"]`;
const threadWindowSelector = "[data-thread-window]";
function promptViewport(threadId: string | null) {
  const viewports = [
    ...document.querySelectorAll<HTMLElement>(
      ".thread-scrollbar:has([data-timeline-row-list])",
    ),
  ];
  const panes = splitLayout?.panes.filter((pane) => pane.threadId === threadId);
  const pane = panes?.find((pane) => pane.isFocused) ?? panes?.[0];
  const byThread =
    pane &&
    viewports.find(
      (node) =>
        node.closest(splitPaneSelector)?.getAttribute("data-split-pane-id") ===
        pane.paneId,
    );
  const byFocus =
    viewports.find((node) =>
      node.closest(threadWindowSelector)?.contains(document.activeElement),
    ) ?? viewports.find((node) => node.closest(focusedPaneSelector));
  return byThread ?? byFocus ?? viewports[0];
}
function jumpPrompt(direction: number, threadId: string | null) {
  const viewport = promptViewport(threadId);
  if (!viewport) return;
  const prompts = [
    ...viewport.querySelectorAll<HTMLElement>(
      '[data-message-column]:has(>[class~="ml-auto"])',
    ),
  ];
  const visible = prompts.filter(
    (node) => node.getBoundingClientRect().height > 0,
  );
  const top = viewport.getBoundingClientRect().top + 35;
  const target =
    direction < 0
      ? [...visible]
          .reverse()
          .find((node) => node.getBoundingClientRect().top < top - 10)
      : visible.find((node) => node.getBoundingClientRect().top > top + 10);
  target?.scrollIntoView({
    block: "start",
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}
export default definePluginApp((app) => {
  app.contentScripts.register({
    id: "dashboard-width",
    mount: () => {
      // BB's Settings page nests several reading-width containers. The live
      // two-column dashboard needs the full pane; leave every other page alone.
      const style = document.createElement("style");
      style.setAttribute("data-picasso-owned", "");
      style.textContent = `div[class*="max-w-"]:has(.cp-dashboard[data-bb-plugin="picasso"]) { max-width: none !important; }`;
      document.head.append(style);
      return () => style.remove();
    },
  });
  app.contentScripts.register({
    id: "theme-variant",
    mount: () => {
      const root = document.documentElement;
      // Palettes live in the generated BB theme. Only the gradient switch is
      // runtime state; the gradient rules in the theme key off this attribute.
      const apply = () => {
        const showGradients = state.loaded && state.prefs.themeGradients;
        if (root.hasAttribute("data-picasso-gradients") !== showGradients) {
          root.toggleAttribute("data-picasso-gradients", showGradients);
        }
      };
      apply();
      listeners.add(apply);
      return () => {
        listeners.delete(apply);
        root.removeAttribute("data-picasso-gradients");
      };
    },
  });
  app.contentScripts.register({
    id: "appearance",
    mount: () => {
      const appearance = mountAppearance(
        state.loaded ? state.prefs : { ...defaults, enabled: false },
      );
      const apply = () =>
        appearance.update(
          state.loaded ? state.prefs : { ...defaults, enabled: false },
        );
      listeners.add(apply);
      return () => {
        listeners.delete(apply);
        appearance.dispose();
      };
    },
  });
  app.slots.experimental_appOverlay({
    id: "preferences",
    component: AppearanceService,
  });
  app.slots.experimental_codeFenceRenderer({
    id: "diagrams",
    languages: ["mermaid"],
    component: Diagram,
  });
  app.slots.navPanel({
    id: "dashboard",
    title: "Picasso",
    icon: "picasso/color-swatch",
    path: "dashboard",
    component: Dashboard,
  });
  app.slots.settingsSection({
    id: "dashboard",
    title: "Picasso",
    component: Dashboard,
  });
  app.commands.register({
    id: "toggle",
    title: "Picasso: toggle chat styling",
    run: async () => {
      await save({ enabled: !state.prefs.enabled });
    },
  });
  app.commands.register({
    id: "scrollbar",
    title: "Picasso: toggle always-visible chat scrollbar",
    run: async () => {
      await save({ alwaysScrollbar: !state.prefs.alwaysScrollbar });
    },
  });
  app.commands.register({
    id: "previous-prompt",
    title: "Picasso: previous prompt",
    defaultShortcut: { key: "ArrowUp", mod: true, alt: true },
    isAvailable: (context) => Boolean(context.threadId),
    run: (context) => jumpPrompt(-1, context.threadId),
  });
  app.commands.register({
    id: "next-prompt",
    title: "Picasso: next prompt",
    defaultShortcut: { key: "ArrowDown", mod: true, alt: true },
    isAvailable: (context) => Boolean(context.threadId),
    run: (context) => jumpPrompt(1, context.threadId),
  });
  app.commands.register({
    id: "density",
    title: "Picasso: cycle message density",
    run: async () => {
      await save({
        density:
          state.prefs.density === "compact"
            ? "normal"
            : state.prefs.density === "normal"
              ? "spacious"
              : "compact",
      });
    },
  });
});
