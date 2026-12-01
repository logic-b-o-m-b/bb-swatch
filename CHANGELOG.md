# Changelog

## 0.6.2 — 2026-12-01

- Fix palette and code theme switching in installed builds by loading theme assets from the plugin directory.

## 0.6.1 — 2026-11-29

- Marketplace listing: overview, screenshots, keywords and category.
- README: drop the Paseo mapping section.

## 0.6.0 — 2026-11-28

- Rename the plugin to **Swatch** — “Color your BB.” The plugin id, `bb swatch` command, theme (`~/.bb/theme/swatch`), skill, dashboard slogan and palette names (Swatch Light, Swatch Dark) follow.
- Light themes: clearer layering. Panels now stand apart from the background (Swatch Light, Linear Light, Bluloco Light, Ayu Light, Tokyo Day), sidebars no longer match white cards, and Tokyo Day and Catppuccin Latte cards are raised above the canvas.
- Ayu Light uses a warm paper background, darker body text and real red, amber and green status text (were gray). Its delete button is a darker red with white text.
- Catppuccin Latte and Nord Light status text keeps its hue at 4.5:1 or more; Bluloco Light warning text is gold.
- Text hierarchy: Tokyo Day muted text is now clearly lighter than body text; Swatch Light and Linear Light body text is slightly softer.
- File link defaults: Catppuccin Latte blue `#1e5fe0`, Ayu Light `#0f6f9f`, Nord Light frost blue `#3a6d9a` (was green), Linear Light `#2f4fc0`. Remembered file link edits are kept.
- Code themes: add the original Ayu Light, Ayu Dark, Bluloco Light, Bluloco Dark, Tokyo Night and Tokyo Day syntax themes.

## 0.5.2 — 2026-11-22

- Use Tabler’s Color Swatch icon for Swatch branding, navigation and the dashboard.
- Retry failed preference edits exactly, including cleared palette colors; keep outstanding edits and errors visible until saved.
- Coalesce rapid preference edits into one pending write and skip unchanged theme files, while retrying failed file writes.
- Refresh preferences and active theme after reconnecting.
- Target prompt navigation at the command's thread in split panes, with a focused-pane fallback.
- Preserve expanded image stacks and scrollbar elements during CSS-only edits; clean up stacks when their images or content change.
- Re-selecting the active palette restores its light/dark mode in BB.
- Remove Steps → Accent. File names now always use the theme’s file color.
- Apply Themes → Custom colors → File link color to the generated theme, so file links and timeline file names share the override.

## 0.5.1 — 2026-11-20

- Remove the Restyle BB chat switch from the dashboard navigation. The command palette entry Swatch: toggle chat styling still turns chat styling off and on.
- Remove the File links choice from Rich text. File links use the theme accent until a File link color is edited in Themes → Custom colors.
- Restore the original theme accents where they already reach 4.5:1 on the background: Catppuccin Mocha mauve `#cba6f7`, Bluloco Light `#d52753` and Tokyo Day blue `#2959aa`. Remembered accent edits are kept.
- Linear Light and Linear Dark use indigo accents matching their gradients and file accents: `#5560be` and `#7c8cff` (were green).
- Nord Dark panel uses nord1 `#3b4252` instead of the non-Nord `#212733`.

## 0.5.0 — 2026-11-20

- Reduce body-text contrast in Swatch Dark and Linear Dark to about 11.5:1 on their canvases.
- Remove Show replies after generation and the private React Fiber integration; discard the retired preference when reading saved settings.
- Sync Plugin SDK to 0.6.157 and require BB 0.50.1+.
- Use the lowercase `swatch` theme id; migrate the previous directory and active theme while keeping palette preferences and the saved code theme pair.

## 0.4.0 — 2026-11-20

- Default both spinners to enabled, with Matrix in the sidebar and Morph in chat.

- Sidebar: halve rotation speed for custom spinners except Matrix. BB and Matrix keep their tempo; chat spinners and pulse animations are unchanged.

- Chat uses the same loader set and animations as the sidebar, with independent selections. Retired chat Orb and Sparkle selections fall back to BB.
- Sidebar loaders: add Orbit duo, Petals, Morph, Atom, Counter rings and Radar with rotation and pulsing; remove Orb and Sparkle from the sidebar (saved selections fall back to BB).

- Themes → **Surfaces & lines**: keep each palette's own surface and line colors (**Swatch palette**, default) or let BB derive them from text and background (**BB derived**, optionally stronger or softer).
- Custom colors gain optional **Sidebar**, **Menus & cards** and **Lines** colors, plus **Success**, **Warning**, **Danger** and **PR merged**. "auto" keeps the palette value; they are cleared with the other custom colors when the edited palette changes.
- Status text colors (`--success-foreground`, `--warning-text`, `--destructive-text`) are always adjusted to at least 4.5:1 on the background; `--destructive-foreground` follows the fill.
- Typography: **Use these fonts across BB** writes the chat and code fonts to `--font-sans`/`--font-mono`; new **Terminal font** sets `--font-terminal`.
- Sidebar: **Sidebar background** (Auto, Same as chat, Panels color).
- Steps: **Step accent** (File accent, Theme accent, Custom) drives `--timeline-accent` — file names in tool rows and the New divider.
- Chat styling uses BB's intended tokens: prompt bubbles and code blocks use `--border-seam`, separators `--border-hairline` (identical to before with Swatch palette lines).
- Themes → **Gradient intensity** (0–100%) under Chat gradients, saved per palette like accents. 85% is each palette's original strength; Restore defaults keeps it.
- Custom colors keep the palette's line color and strength (moved with the custom background and text) instead of a fixed 22% text mix, so lines no longer get stronger when custom colors are switched on.
- Restore defaults keeps Surfaces, Lines and Sidebar background along with palettes and accents.

## 0.3.0 — 2026-11-20

- Swatch is now a standard BB light/dark theme. Choose a light palette and a dark palette separately (families can be mixed); BB's light/dark switch picks between them instead of the palette forcing the mode.
- The theme file is generated with `:root, .light` and `.dark` blocks containing resolved custom properties only, so BB Settings and Theme Preview measure the colors actually in use. Runtime `--swatch-*` properties and `data-swatch-variant` are gone; only the chat gradient switch remains a runtime attribute.
- Remembered accents and custom colors are written into the theme file for the mode of the edited palette instead of being injected over every mode. A failed theme write is logged and never loses saved preferences.
- Saved single-variant preferences migrate: the old variant becomes the palette for its own mode.

## Unreleased (before 0.3.0)

- Text on the accent (switch knob, selected controls) is always white in light themes.
- Regenerate the BB theme files on every plugin start so palette changes apply after an update, not only on first install.
- Fix switch knob and other on-accent text colors for variants whose accent changed (foreground fallbacks now match the new accents).
- Default accents adjusted to reach 4.5:1 against the theme background (same hue and saturation): Swatch Light `#c806bf`, Ayu Light `#b75b1e`, Nord Light `#4e6f97`, Tokyo Day `#2666c0`, Linear Light `#457e2c`, Catppuccin Mocha `#a664f6`, Bluloco Dark `#3993ff`.
- File link color is a Custom colors picker like the others, shown only with Use custom colors, and remembered per theme variant.
- Compact, always-visible contrast line under the theme list: Text, Accent, File link.
- Chat gradients switch moved above the theme list.
- Rename the Code Theme page to Code Themes.
- Catppuccin Latte defaults to file link color `#6d08e7`.
- Swatch Light: accent `#f207e7`, file link `#2569ad`. Ayu Light: accent `#db6d24`, file link `#127baf`.
- Nord Light file link `#297a06`. Bluloco Light: accent `#c1244b`, file link `#7539d9`. Tokyo Day: accent `#2a71d4`, file link `#7638c7`.
- Linear Light file link `#110ec4`.

## 0.2.4 — 2026-11-19

- Remove Save as theme accent: editing the accent remembers it for the current variant automatically.
- Show Reset to theme default (accent and file link) only when the color differs from the theme default.
- Move the contrast readout below the file link color and include file link contrast.

## 0.2.3 — 2026-11-19

- Theme variants can define a default file link color; Nord Light uses `#389211`. Selecting the variant, Restore defaults and `bb swatch reset` apply it, and the File link color row offers Reset to theme default.

## 0.2.2 — 2026-11-19

- Color callout icons, bars and card tints by type using the theme's status tokens (note/important: accent, tip: success, warning: warning, caution: destructive).
- Rich text preview shows note, warning and caution callouts.

## 0.2.1 — 2026-11-19

- Show a "+N" count of hidden images on collapsed image stacks, in chat and in the live preview.

## 0.2.0 — 2026-11-19

- Show the Swatch name above the slogan in the dashboard sidebar.
- Add `bb swatch import '<json>'` to apply saved preferences, e.g. when migrating from the old ID.

## 0.1.1 — 2026-11-17

- Decorate changed chat subtrees instead of rescanning every open chat during streaming.
- Cache short-prompt measurements and invalidate on text, size and font changes.
- Batch scrollbar geometry reads before style writes, once per animation frame.
- Release pending work and prompt observers when panes close or appearance is disabled.
- Add regression coverage for four simultaneous chat panels.
