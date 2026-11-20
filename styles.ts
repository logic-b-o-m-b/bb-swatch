import type { Preferences } from "./preferences";
import { sidebarSpinnerCss } from "./sidebar-spinners";
/** Only validated preferences reach this builder. Font strings cannot contain CSS syntax. */
export function chatCss(p: Preferences, scope = "html[data-picasso]") {
  if (!p.enabled) return "";
  const md = `${scope} :is([data-message-column] [data-markdown-preview],.cp-preview-markdown,.cp-user [data-markdown-preview])`;
  const rule = (selector: string, css: string) => `${md}${selector}{${css}}`;
  const toolHeader = `${scope} :is([class~="group/timeline-row"]>button,[data-timeline-row-id]>div>div[class~="text-left"][class~="items-center"])`;
  const toolRows = `${scope} :is([class~="group/timeline-row"],[data-timeline-row-id]>div:has(>div[class~="text-left"][class~="items-center"]))`;
  // BB removes the clipped attribute when expanded, but keeps the scroll wrapper.
  const prompt = `${scope} :is([data-message-column]>[class~="ml-auto"]>div>div>[class~="overflow-x-auto"],.cp-user>.cp-preview-prompt)`;
  // BB renders a plain status row or an expandable reasoning header outside the timeline rows.
  const thread = `${scope} [data-thread-window]`;
  const scrollToLatest = `${thread} button[aria-label="Scroll to latest event"],${scope} .cp-preview-scroll-latest`;
  const chatSpinner = `${scope} .cp-chat-spinner`;
  const showChatSpinner = p.chatSpinner && p.loader !== "bb";
  const sidebarSpinner = `${scope} .cp-sidebar-spinner`;
  const sidebarRotationScale =
    p.sidebarLoader === "bb" || p.sidebarLoader === "matrix" ? 1 : 2;
  const previewSpinner = `${scope} .cp-loader`;
  const spinner = showChatSpinner
    ? `${previewSpinner},${chatSpinner}`
    : previewSpinner;
  const spinnerStyle = {
    bb: "border:2px solid color-mix(in srgb,currentColor 28%,transparent);border-top-color:currentColor;border-radius:50%",
    spokes: "border:2px dashed currentColor;border-radius:50%",
    matrix:
      "background:radial-gradient(circle,currentColor 1px,transparent 2px) 0 0/5px 5px;animation:cp-pulse 1s infinite",
    snake:
      "border:2px solid transparent;border-top-color:currentColor;border-right-color:currentColor;border-radius:50%",
  };
  const spinnerRule = (
    selector: string,
    kind: Preferences["loader"] | Preferences["sidebarLoader"],
    rotationScale = 1,
  ) =>
    `${selector}{display:inline-block;box-sizing:border-box;width:${p.loaderSize}px;height:${p.loaderSize}px;color:var(--primary);vertical-align:middle;animation:cp-spin ${1.5 * rotationScale}s linear infinite;${spinnerStyle[kind as keyof typeof spinnerStyle] ?? "animation:none"}}`;
  const callout = " :is([data-callout],[data-picasso-callout])";
  const calloutIcons = {
    note: "ⓘ",
    tip: "✦",
    important: "!",
    warning: "⚠︎",
    caution: "⛔︎",
  };
  // Status tokens come from the active BB theme (every Picasso variant defines them).
  const calloutColors = {
    note: "var(--primary)",
    tip: "var(--success,#10b981)",
    important: "var(--primary)",
    warning: "var(--warning,#d97706)",
    caution: "var(--destructive,#e11d48)",
  };
  const calloutStyle = {
    card: {
      block: 14,
      inline: 14,
      decoration:
        "border-radius:8px;background:color-mix(in srgb,var(--cp-callout-color) 9%,var(--muted))",
    },
    bar: {
      block: 8,
      inline: 16,
      decoration: "border-left:3px solid var(--cp-callout-color)",
    },
    inline: { block: 4, inline: 0, decoration: "" },
  }[p.callouts];
  const gap = { compact: 4, normal: 10, spacious: 18 }[p.density];
  return `
${p.accentScrollToLatestBorder ? `${scrollToLatest}{border-color:var(--primary)!important}` : ""}
${md}{font-family:${p.font ? JSON.stringify(p.font) : "inherit"};font-size:${p.fontSize}px!important;line-height:${p.lineHeight}!important}
${md} p,${md} li{font-size:inherit;line-height:inherit}
${md} :is(pre,code){font-family:${p.codeFont ? JSON.stringify(p.codeFont) : "ui-monospace,monospace"}!important;font-size:${p.codeSize}px!important}
${scope} [data-timeline-row-list]>[data-timeline-items]{row-gap:${gap}px!important}
${scope} .cp-preview-chat{padding:24px;display:flex;flex-direction:column;row-gap:${gap}px}
${scope} .cp-preview-chat>:is(.cp-user,.cp-tool-examples,.cp-preview-composer){margin-block:0!important}
${scope} .cp-tool-example{margin-block:${gap / 2}px}
${scope} .cp-preview-step{opacity:${p.toolStrength};font-size:13px;margin:16px 0}
${toolRows}{opacity:${p.toolStrength}!important}
${toolRows} [class~="opacity-40"]{opacity:1!important}
${toolRows}:is(:hover,:focus-within){opacity:1!important}
${p.compactTools ? `${toolHeader}{min-height:0!important;padding-block:0!important;font-size:var(--cp-preview-tool-size,12px)!important;line-height:var(--cp-preview-tool-line-height,18px)!important}${toolHeader} [class~="text-sm"]{font-size:inherit!important;line-height:inherit!important}` : ""}
${scope} :is(.cp-user,[data-message-column]>[class~="ml-auto"]>div>div:has(>[data-image-gallery-clipped])){border-radius:14px;padding:12px 16px;${p.userStyle === "plain" ? "border:0;background:transparent!important" : p.userStyle === "outlined" ? "border:1px solid var(--border);background:transparent!important" : "background:var(--surface-recessed,var(--muted));border:1px solid var(--border-seam,var(--border))"}}
${scope} [data-message-column]>[class~="ml-auto"]{max-width:85%}
${prompt}[data-image-gallery-clipped]{max-height:${6 * p.fontSize * p.lineHeight}px;overflow-y:hidden}
${prompt}+div>button[aria-expanded]{color:var(--primary)}
${scope} :is(img[data-markdown-image],.cp-preview-image){max-height:${{ small: "140px", large: "280px", "extra-large": "420px", inline: "none" }[p.imageSize]}!important;max-width:100%;object-fit:contain;border-radius:8px}
${scope} .cp-stack{display:flex;gap:10px;overflow-x:auto;padding:8px;align-items:center}
${scope} .cp-stack:not(.cp-stack-open)>:not(:first-child){margin-left:-90px;transform:rotate(4deg)}
${scope} .cp-stack img{max-width:240px;cursor:pointer}
${scope} .cp-stack:not(.cp-stack-open){position:relative;width:fit-content;max-width:100%}
${scope} .cp-stack:not(.cp-stack-open)[data-picasso-stack-more]::after,${scope} .cp-stack-count{content:"+" attr(data-picasso-stack-more);position:absolute;right:18px;bottom:16px;z-index:1;padding:3px 10px;border-radius:999px;background:color-mix(in srgb,var(--background) 82%,transparent);border:1px solid var(--border);color:var(--foreground);font-size:13px;font-weight:600;line-height:18px;pointer-events:none;backdrop-filter:blur(6px)}
${scope} .cp-stack-toggle{font-size:12px;color:var(--primary);cursor:pointer}
${spinnerRule(spinner, p.loader)}
${sidebarSpinnerCss(previewSpinner, p.loader, p.loaderSize)}
${showChatSpinner ? sidebarSpinnerCss(chatSpinner, p.loader, p.loaderSize) : ""}
${spinnerRule(sidebarSpinner, p.sidebarLoader, sidebarRotationScale)}
${sidebarSpinnerCss(sidebarSpinner, p.sidebarLoader, p.loaderSize, sidebarRotationScale)}
${p.sidebarLoader === "matrix" ? `${sidebarSpinner}{animation-duration:1.5s}` : ""}
${showChatSpinner ? `${chatSpinner}{flex:none;margin-inline-end:0.5rem;pointer-events:none}` : ""}
${scope} .cp-sidebar-spinner-original{display:none!important}
${scope} .cp-sidebar-spinner{flex:none;pointer-events:none}
${rule(" blockquote", p.quote === "card" ? "border:0;border-radius:8px;background:var(--muted);padding:14px 18px" : p.quote === "italic" ? "border:0;font-style:italic;padding:4px 20px" : "border-left:3px solid var(--primary);padding:4px 16px")}
${rule(" table", `width:100%;border-collapse:separate!important;border-spacing:0;font-size:0.9em;border-radius:${p.tableRadius}px;overflow:hidden`)}
${rule(" thead tr:first-child>:first-child", `border-top-left-radius:${p.tableRadius}px`)}
${rule(" thead tr:first-child>:last-child", `border-top-right-radius:${p.tableRadius}px`)}
${rule(" tbody tr:last-child>:first-child", `border-bottom-left-radius:${p.tableRadius}px`)}
${rule(" tbody tr:last-child>:last-child", `border-bottom-right-radius:${p.tableRadius}px`)}
${rule(" :is(td,th)", `padding:9px 12px;border:${p.table === "grid" ? "1px solid var(--border)" : "0"};border-bottom:1px solid var(--border);text-align:left`)}
${p.table === "striped" ? rule(" tr:nth-child(even)", "background:var(--muted)") : ""}
${p.table === "bordered" ? rule(" table", `border:1px solid var(--border);border-radius:${p.tableRadius}px`) : ""}
${p.table === "minimal" ? rule(" td", "border:0") : ""}
${p.fileLinkStyle !== "native" ? rule(' a:is([href^="file:"],[data-clipboard-inline-code],[data-cp-file-link])', `color:${p.fileLinkStyle === "accent" ? "var(--primary)" : p.fileLinkColor}!important;text-decoration-color:currentColor`) + rule(' a:is([href^="file:"],[data-clipboard-inline-code],[data-cp-file-link]) :is(code,span)', "color:inherit!important") : ""}
${rule(" pre", `padding:16px;border-radius:8px;overflow:auto;background:var(--surface-recessed,var(--muted));${p.codeBlock === "gutter" ? "border-left:3px solid var(--primary)" : p.codeBlock === "bare" ? "border:0;background:transparent" : "border:1px solid var(--border-seam,var(--border))"}`)}
${rule(" div:has(>pre.bb-code-highlight)", `border-radius:8px;overflow:hidden;${p.codeBlock === "bare" ? "border:0;background:transparent" : p.codeBlock === "gutter" ? "border:0;border-left:3px solid var(--primary)" : "border:1px solid var(--border-seam,var(--border))"}`)}
${rule(" pre.bb-code-highlight", "border:0;border-radius:0")}
${p.codeBlock === "bare" ? rule(" div:has(>pre.bb-code-highlight)>div:first-child", "background:transparent;opacity:.45") + rule(" div:has(>pre.bb-code-highlight):is(:hover,:focus-within)>div:first-child", "opacity:1") : ""}
${rule(" :not(pre)>code", `padding:2px 5px;border-radius:4px;${p.inlineCode === "tinted" ? "color:var(--primary);background:transparent" : p.inlineCode === "outlined" ? "border:1px solid var(--border);background:transparent" : "background:var(--muted)"}`)}
${rule(" :is(h1,h2,h3,h4)", `font-weight:600;line-height:1.3;margin:1.3em 0 .65em;${p.headings === "rule" ? "border-bottom:1px solid var(--border);padding-bottom:8px;font-size:1.15em" : p.headings === "marker" ? "border-left:3px solid var(--primary);padding-left:12px" : ""}`)}
${p.headings === "scale" ? rule(" h1", "font-size:1.8em") + rule(" h2", "font-size:1.4em") + rule(" h3", "font-size:1.15em") : ""}
${rule(" ul", `padding-left:22px;list-style:${p.lists === "dashes" ? '"–  "' : "disc"}`)}
${p.lists === "timeline" ? rule(" ul", "border-left:1px solid var(--border);list-style:circle") : ""}
${rule(" li", "margin:5px 0")}
${rule(callout, `--cp-callout-icon:"ⓘ";--cp-callout-color:var(--primary);position:relative;padding:${calloutStyle.block}px ${calloutStyle.inline}px;padding-inline-start:calc(${calloutStyle.inline}px + 1.6em);${calloutStyle.decoration}`)}
${rule(`${callout}::before`, `content:var(--cp-callout-icon) / "";position:absolute;inset-block-start:${calloutStyle.block}px;inset-inline-start:${calloutStyle.inline}px;color:var(--cp-callout-color);font-style:normal;font-weight:600;pointer-events:none`)}
${Object.entries(calloutIcons)
  .map(([type, icon]) =>
    rule(
      ` :is([data-callout="${type}" i],[data-picasso-callout="${type}"])`,
      `--cp-callout-icon:"${icon}";--cp-callout-color:${calloutColors[type as keyof typeof calloutColors]}`,
    ),
  )
  .join("")}
${rule(" hr", `margin:24px 0;border:0;border-top:${p.rule === "dots" ? "3px dotted" : p.rule === "dashed" ? "1px dashed" : "1px solid"} var(--border-hairline,var(--border))`)}
${p.wrapDiffs ? `${scope} [data-timeline-file-diff]{overflow-wrap:anywhere;white-space:pre-wrap}` : ""}
${
  p.alwaysScrollbar
    ? `${scope} .cp-scroll-viewport{scrollbar-width:none!important}${scope} .cp-scroll-viewport::-webkit-scrollbar{display:none!important}
${scope} .cp-file-scroll-viewport{scrollbar-width:auto;scrollbar-color:auto}
${scope} .cp-file-scroll-viewport::-webkit-scrollbar:vertical{width:0!important}
${scope} .monaco-editor .editor-scrollable > .cp-monaco-scrollbar{opacity:1;pointer-events:auto;transition:none}
${scope} .monaco-editor .editor-scrollable > .cp-monaco-scrollbar > .slider{width:6px!important;left:50%!important;transform:translateX(-50%);border-radius:5px;background-color:var(--foreground)!important;opacity:${p.inactiveScrollbarOpacity};transition:opacity .15s}
${scope} .monaco-editor .editor-scrollable > .cp-monaco-scrollbar:hover > .slider,${scope} .monaco-editor .editor-scrollable > .cp-monaco-scrollbar > .slider.active{opacity:${p.activeScrollbarOpacity}}
@media(prefers-reduced-motion:reduce){${scope} .monaco-editor .editor-scrollable > .cp-monaco-scrollbar > .slider{transition:none}}`
    : ""
}
@keyframes cp-spin{to{transform:rotate(360deg)}}@keyframes cp-pulse{50%{opacity:.3;transform:scale(.8)}}
@media(prefers-reduced-motion:reduce){${spinner},${previewSpinner} i,${chatSpinner} i,${sidebarSpinner},${sidebarSpinner} i{animation:none!important}}
${!p.phoneRows ? `@media(max-width:719px){${toolRows}{opacity:1!important}${toolHeader}{min-height:0;font-size:var(--cp-preview-tool-size,14px)!important;line-height:var(--cp-preview-tool-line-height,20px)!important}}` : ""}
`;
}
