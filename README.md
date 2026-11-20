# Picasso for BB

Tune chat from a live preview dashboard, with persistent preferences shared across BB windows.

## Open it

The plugin is installed locally. Choose **Picasso** in BB’s navigation rail (or More), then choose a page:

- **Themes** — Chat gradients switch above the palette list; optional custom background, panel, text, accent and file link colors initialized from the active theme (accent and file link are remembered per variant); a compact contrast line under the theme list (text, accent, file link), always visible.
- **Code Themes** — independent light and dark syntax themes for native diffs, file previews and chat code blocks. Both groups include **BB Default**. The diff and chat previews use the current BB mode.
- **Typography** — chat and code fonts, text sizes and line height.
- **Chat** — compact, normal or spacious vertical spacing between replies, prompts and step rows; bubble, outlined or plain prompts; a six-line collapsed preview with BB’s own expand control in the theme accent; image thumbnail sizes and image stacks; the shared set of ten working indicators and a switch for the chat spinner; and an accent border for the scroll-to-latest button with a live preview.
- **Sidebar** — a separate switch and loader style for the spinner on working threads.
- **Steps** — smaller native BB tool text (12px instead of 14px), row opacity, hover/focus emphasis, wrapping timeline diffs, native BB completed-turn grouping, and a phone styling switch.
- **Rich text** — quote, table, code block, inline code, heading, list, callout and separator variants; table corner radius (0–24px). Choose BB’s Mermaid renderer or Pele, with source and full-screen controls and fallback to BB for unsupported input.
- **Scrollbar** — an always-visible, draggable scrollbar for chat and file previews, plus separate active and inactive thumb opacity from 0–100%. Hovering over the scrollbar, focusing it with the keyboard or dragging it uses the active value (100% by default). Supports track clicks, wheel, arrows, Page Up/Down and Home/End. Only appears when the conversation overflows.

Choose **picasso** in BB Settings → Appearance to use the saved Picasso palettes. **Picasso → Themes** shows all 14 variants adapted from the CodeFactory dashboard, split into Light and Dark. Pick one palette for each mode — they can come from different families, such as Catppuccin Latte with Tokyo Night. BB’s own light/dark switch chooses between them; selecting a palette also switches BB to its mode once so you can see it. **Surfaces & lines** chooses whether sidebar, menus, cards, code blocks and borders keep each palette’s own colors (Picasso palette, the default) or are derived by BB from text and background. Picasso writes both palettes into a standard BB theme file (`~/.bb/theme/picasso/theme.css`) with `:root, .light` and `.dark` blocks, so BB Settings and Theme Preview see the real values. The file is regenerated on every palette change and plugin start; do not edit it by hand. The most recently selected palette is the one **Use custom colors** and the accent editor change (its name is shown in the Custom colors heading). An edited accent is remembered for that variant automatically; **Reset to theme default** (shown only when the accent differs) restores its palette accent. Chat gradients uses the original CodeFactory colors and strengths across the transcript and composer. Turn it off in Themes for a plain chat background. Palette settings are available when Picasso is active.

The preview includes long prompts, real image dimensions, native BB-style tool headers, a native diff with a long line, file links and rounded tables. Focusing a control brings the corresponding example into view.

Changes save automatically. The command palette entry **Picasso: toggle chat styling** turns the chat appearance layer off and on; themes and code themes stay active. **Restore defaults** resets chat styling and keeps Picasso’s theme settings, BB’s active theme and completed-turn grouping.

Code Themes uses BB’s native custom-theme support. Picasso saves the selected pair alongside its palette CSS in the generated `picasso` theme. Selecting a Picasso variant again reuses that pair. Chat code blocks use the selected palette with BB’s Markdown highlighter.

The plugin ID and CLI command are both `picasso`.

## Install and develop

Requires BB 0.50.1+ and Plugin SDK 0.6.157+. The SDK dependency is pinned to the version used by the current BB release.

```sh
npm ci
npm run typecheck
npm test
bb plugin build
bb plugin install . --yes
bb plugin dev
```

For a managed workspace install, BB preserves a copy of the source if it later removes that workspace; the install command reports the destination.

```sh
bb picasso show
bb picasso reset
bb picasso import '<preferences JSON>'
bb plugin disable picasso
```

The command palette includes styling and scrollbar toggles, density cycling, and previous/next prompt navigation. Default prompt shortcuts are Command/Ctrl + Alt + Up/Down; change bindings in Settings → Keyboard. Prompt navigation operates on currently realized messages in BB’s windowed timeline.

## How this maps to Paseo

The layout and options follow the reference dashboard, using BB’s native capabilities where available. This is a BB implementation, not a binary-compatible Paseo plugin.

| Reference feature | BB implementation |
| --- | --- |
| Appearance dashboard and live preview | Themes, Typography, Chat, Sidebar, Steps, Rich text and Scrollbar |
| Colors and fonts | Shared BB theme selection, plus chat-specific colors and typography |
| Quiet tool rows and merged steps | Smaller native BB tool labels plus BB’s own completed-turn grouping |
| Tool details, errors and turn summaries | Preserved native BB controls and summaries |
| Rich text variants | Scoped styling on BB’s existing Markdown |
| Images | BB’s native attachment viewer; configurable thumbnails and same-paragraph image stacks |
| Working indicators | Chat and sidebar: BB, spokes, matrix, snake, Orbit duo, Petals, Morph, Atom, Counter rings and Radar. Each has an independent selection. |
| Diagrams | Native BB Mermaid or bounded server-side Pele rendering in a sandboxed frame |
| Prompt navigation and palette toggles | Plugin commands and configurable shortcuts |
| Scrollbar controls | Persistent rail with active and inactive opacity, including when macOS hides native scrollbars |

Paseo-specific timeline transformers, its appended changed-file/failed-command recap records, icon fonts, Chinese dashboard translation and its managed Chrome download service are not copied. BB owns its timeline, summaries and browser. Assistant replies stream normally; Picasso does not inspect React internals or delay their display. Image stacks currently cover adjacent images inside the same Markdown paragraph, not separate paragraphs.

## Implementation and lifecycle

The dashboard and Mermaid fence renderer use public SDK slots. A full-trust content script decorates BB’s current DOM; it never changes provider messages. DOM selectors and Pierre diff internals may need updating after a BB release. Every observer, event listener, timer, inserted node, custom scrollbar and temporary class/attribute is removed on reload or disable. Reduced-motion preferences are respected.

Preferences live in plugin-scoped BB KV storage, use validated partial updates and serialize concurrent writes. Invalid colors, font CSS syntax and out-of-range values are rejected. There is no telemetry. Pele disables links/images and caps source, graph edges and output size; generated SVG is displayed in an empty sandbox with network access blocked.

The test suite covers persistence across reload, concurrent updates, input validation, scrollbar keyboard behavior and cleanup, indicator lifecycle, and diagram rendering. 

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution and icon licensing.
