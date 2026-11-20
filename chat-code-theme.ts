import type { PluginCodeThemeData } from "@get-bb/plugin-sdk/app";
import { defaultCodeThemes } from "./code-themes";

const tokenScopes = {
  identifier: ["variable.other", "variable"],
  sign: ["punctuation", "keyword.operator"],
  comment: ["comment", "comment.line"],
  keyword: ["keyword", "keyword.control", "storage"],
  string: ["string", "string.quoted"],
  class: ["entity.name.type", "entity.name.class", "support.type"],
  property: [
    "variable.other.property",
    "meta.object-literal.key",
    "support.type.property-name",
  ],
  entity: ["entity.name.function", "support.function", "entity.name"],
  jsxliterals: ["entity.name.tag", "support.class.component"],
};

const hexColor = /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i;

export function chatCodeThemeCss(theme: PluginCodeThemeData | null) {
  if (
    !theme ||
    theme.name === defaultCodeThemes.dark ||
    theme.name === defaultCodeThemes.light
  )
    return "";
  if (!hexColor.test(theme.fg)) return "";

  const colors = new Map<string, string>();
  for (const { scope, settings } of theme.tokenColors) {
    if (!scope || !settings.foreground || !hexColor.test(settings.foreground))
      continue;
    const scopes = typeof scope === "string" ? [scope] : scope;
    for (const selector of scopes.flatMap((value) => value.split(","))) {
      colors.set(selector.trim(), settings.foreground);
    }
  }

  // BB's Markdown lexer groups tokens more broadly than the TextMate diff lexer.
  const declarations = Object.entries(tokenScopes).map(([token, scopes]) => {
    const color =
      scopes.map((scope) => colors.get(scope)).find(Boolean) ?? theme.fg;
    return `--sh-${token}:${color}`;
  });
  return `:root pre.bb-code-highlight{${declarations.join(";")};color:${theme.fg}}`;
}
