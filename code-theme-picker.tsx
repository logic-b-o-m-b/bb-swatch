import { useEffect, useState } from "react";
import {
  experimental_Icon as Icon,
  useRpc,
  useSdk,
} from "@get-bb/plugin-sdk/app";
import type { z } from "zod";
import type { rpcContract } from "./server";
import {
  codeThemes,
  codeThemeChange,
  picassoCodeThemeId,
} from "./code-themes";

export function CodeThemePicker() {
  const sdk = useSdk();
  const rpc = useRpc<typeof rpcContract>();
  const [appearance, setAppearance] =
    useState<Awaited<ReturnType<typeof sdk.theme.get>>>();
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState("");
  const active = appearance?.themeId === picassoCodeThemeId;
  const selected = appearance?.resolvedCodeTheme;

  useEffect(() => {
    let request: AbortController | undefined;
    async function refresh() {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      try {
        const theme = await sdk.theme.get({ signal });
        if (!signal.aborted) setAppearance(theme);
      } catch {
        if (!signal.aborted) setAppearance(undefined);
      }
    }
    const unsubscribe = sdk.subscribe({
      event: "system:config-changed",
      callback: refresh,
    });
    void refresh();
    return () => {
      request?.abort();
      unsubscribe();
    };
  }, [sdk]);

  async function change(
    id: string,
    selection: z.infer<typeof codeThemeChange>,
  ) {
    if (!active || pending || !appearance) return;
    setPending(id);
    setError("");
    try {
      await rpc.call("setCodeTheme", selection);
      const current = await sdk.theme.get();
      if (current.themeId === picassoCodeThemeId) {
        setAppearance(
          await sdk.theme.set({
            themeId: picassoCodeThemeId,
            faviconColor: current.faviconColor,
          }),
        );
      } else {
        setAppearance(current);
      }
    } catch {
      setError("Could not apply the code theme. Select it again to retry.");
    } finally {
      setPending(undefined);
    }
  }

  return (
    <>
      <fieldset
        className="cp-themes"
        disabled={!active || pending !== undefined}
        aria-busy={pending !== undefined}
        aria-label="Code themes"
      >
        {(["light", "dark"] as const).map((mode) => (
          <section key={mode}>
            <h2>{mode === "light" ? "Light mode" : "Dark mode"}</h2>
            <ul>
              {Object.entries(codeThemes[mode]).map(([id, name]) => {
                const resolved = selected?.[mode];
                const file = resolved ? selected?.files[resolved] : undefined;
                const pressed =
                  active &&
                  (resolved === id ||
                    (id.endsWith(".json") && file?.displayName === name));
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-pressed={pressed}
                      aria-busy={pending === id || undefined}
                      onClick={() => {
                        if (!pressed || error) {
                          void change(
                            id,
                            codeThemeChange.parse({ [mode]: id }),
                          );
                        }
                      }}
                    >
                      <span className="cp-theme-name" title={name}>
                        {name}
                      </span>
                      <span className="cp-theme-indicator" aria-hidden="true">
                        {pending === id ? (
                          <Icon name="Loading" className="animate-spin" />
                        ) : pressed ? (
                          <Icon name="Check" />
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </fieldset>
      {appearance && !active && (
        <p className="cp-muted" role="status">
          Select Picasso in Themes to edit its code colors.
        </p>
      )}
      {error && (
        <p className="cp-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
