import { useEffect, useState, type ReactNode } from "react";
import {
  experimental_Icon as Icon,
  useRpc,
  useSdk,
} from "@get-bb/plugin-sdk/app";
import { picassoCodeThemeId } from "./code-themes";
import type { rpcContract } from "./server";
import { themeVariants, type ThemeVariant } from "./theme-variants";
import { syncBbMode } from "./sync-bb-mode";
const variants = Object.entries(themeVariants) as [
  ThemeVariant,
  (typeof themeVariants)[ThemeVariant],
][];

export function ThemePicker({
  variant,
  lightVariant,
  darkVariant,
  children,
  header,
  loaded,
  preferenceError,
  onSelect,
  onRetry,
}: {
  variant: ThemeVariant;
  lightVariant: ThemeVariant;
  darkVariant: ThemeVariant;
  children: ReactNode;
  header?: ReactNode;
  loaded: boolean;
  preferenceError: string | null;
  onSelect: (variant: ThemeVariant) => Promise<boolean>;
  onRetry: () => void;
}) {
  const sdk = useSdk();
  const rpc = useRpc<typeof rpcContract>();
  const [activeId, setActiveId] = useState<string>();
  const [pending, setPending] = useState<ThemeVariant>();
  const [changeError, setChangeError] = useState("");
  const isActive = activeId === picassoCodeThemeId;

  useEffect(() => {
    let request: AbortController | undefined;
    async function load() {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      try {
        const theme = await sdk.theme.get({ signal });
        if (!signal.aborted) setActiveId(theme.themeId);
      } catch {
        if (!signal.aborted) setActiveId(undefined);
      }
    }
    const unsubscribe = sdk.subscribe({
      event: "system:config-changed",
      callback: load,
    });
    const unsubscribeConnection = sdk.subscribe({
      event: "realtime:connection",
      callback: ({ reconnected }) => {
        if (reconnected) void load();
      },
    });
    void load();
    return () => {
      request?.abort();
      unsubscribe();
      unsubscribeConnection();
    };
  }, [sdk]);

  async function select(next: ThemeVariant) {
    if (!loaded || pending) return;
    if (next === variant && isActive && !preferenceError) {
      syncBbMode(themeVariants[next].mode === "Dark" ? "dark" : "light");
      return;
    }
    setPending(next);
    setChangeError("");
    try {
      if ((next !== variant || preferenceError) && !(await onSelect(next)))
        return;
      // Show the palette that was just picked. BB's own mode switch stays in
      // charge afterwards: each mode keeps its selected palette.
      syncBbMode(themeVariants[next].mode === "Dark" ? "dark" : "light");
      if (!isActive) {
        await rpc.call("ensureTheme");
        const theme = await sdk.theme.set(picassoCodeThemeId);
        setActiveId(theme.themeId);
      }
    } catch {
      setChangeError("Could not activate Picasso. Select a variant to retry.");
    } finally {
      setPending(undefined);
    }
  }

  return (
    <div className="cp-themes">
      {preferenceError && (
        <div className="cp-error" role="alert">
          {loaded
            ? "Could not save the theme settings."
            : "Could not load Picasso theme settings."}
          <button
            type="button"
            onClick={loaded && !isActive ? () => void select(variant) : onRetry}
          >
            Retry
          </button>
        </div>
      )}
      {changeError && (
        <p className="cp-error" role="alert">
          {changeError}
        </p>
      )}
      <p className="cp-theme-status cp-muted" role="status">
        {!loaded
          ? "Loading saved variant…"
          : isActive
            ? "Picasso is active in BB."
            : "Select a variant to activate Picasso in BB."}
      </p>
      <p className="cp-muted">
        Pick one palette for light mode and one for dark mode. BB’s light and
        dark switch chooses between them.
      </p>
      {header && (
        <fieldset
          className="cp-theme-options cp-theme-header"
          disabled={!loaded || !isActive || pending !== undefined}
        >
          {header}
        </fieldset>
      )}
      {(["Light", "Dark"] as const).map((mode) => (
        <section key={mode}>
          <h2>{mode}</h2>
          <ul>
            {variants
              .filter(([, variant]) => variant.mode === mode)
              .map(([id, { name }]) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={
                      isActive &&
                      id === (mode === "Light" ? lightVariant : darkVariant)
                    }
                    aria-current={id === variant ? "true" : undefined}
                    title={
                      id === variant
                        ? "Custom colors and accent below edit this palette"
                        : undefined
                    }
                    aria-disabled={!loaded || pending !== undefined}
                    aria-busy={id === pending || undefined}
                    onClick={() => void select(id)}
                  >
                    <span className="cp-theme-name" title={name}>
                      {name}
                    </span>
                    <span className="cp-theme-indicator" aria-hidden="true">
                      {id === pending ? (
                        <Icon name="Loading" className="animate-spin" />
                      ) : isActive &&
                        id ===
                          (mode === "Light" ? lightVariant : darkVariant) ? (
                        <Icon name="Check" />
                      ) : null}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <fieldset
        className="cp-theme-options"
        disabled={!loaded || !isActive || pending !== undefined}
      >
        {children}
      </fieldset>
    </div>
  );
}
