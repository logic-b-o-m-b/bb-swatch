---
name: picasso
description: Inspect or reset the installed Picasso appearance plugin, or explain where its chat styling and scrollbar options live.
---

Open Picasso from BB’s navigation rail for Themes, Code Themes, Typography, Chat, Sidebar, Steps, Rich text and Scrollbar. Choices save across windows. Sidebar contains Spinner in sidebar and Sidebar loader. Chat and the sidebar use independent spinner styles and share the size selected in Chat. Scrollbar contains Always show chat scrollbar plus Inactive opacity and Active opacity (each 0–100%); hovering over the scrollbar, keyboard focus and dragging use the active value (100% by default).

Read preferences with `bb picasso show`. Reset plugin appearance preferences only when requested with `bb picasso reset`. Theme palettes, BB’s active theme and completed-turn grouping survive this reset.

The command palette offers Picasso styling and scrollbar toggles, density cycling and prompt navigation. Turn the chat appearance layer off or on with the palette command “Picasso: toggle chat styling” (themes stay active); disable the whole plugin with `bb plugin disable picasso`. No provider transcript is rewritten. DOM styling may need maintenance after BB updates. The README records the mapping to Paseo and remaining differences.

Choose picasso in BB Settings → Appearance to use the saved Picasso palettes. Picasso → Themes lists 14 palettes adapted from the CodeFactory dashboard, split into Light and Dark. Pick one palette for each mode; families can be mixed. BB’s own light/dark switch chooses between them, and selecting a palette also switches BB to its mode once. Surfaces & lines keeps each palette’s own surface and line colors (Picasso palette, default) or lets BB derive them. Picasso writes both palettes to the standard theme file `~/.bb/theme/picasso/theme.css` (`:root, .light` and `.dark` blocks), regenerated on every palette change and plugin start; do not edit it by hand. Use custom colors and the accent editor change the most recently selected palette. An edited accent is remembered per palette automatically. Reset to theme default appears only when the accent differs and restores the palette accent. The Chat gradients switch and Gradient intensity control the original CodeFactory gradients behind the transcript and composer. Theme controls are available when Picasso is active.

Rich text contains Table rounding (0–24px). File links and file names in Steps use the theme’s file accent; File link color in Themes → Custom colors (shown with Use custom colors) overrides that theme token, remembered per palette. A compact contrast line under the theme list always shows text, accent and file link contrast. Steps → Smaller tool text changes native BB labels from 14px to 12px; it does not merge rows. Focusing a control scrolls the right-hand preview to its example.

Assistant replies always stream normally; Picasso does not defer or hide generated replies.

Chat → Navigation → Accent border on scroll-to-latest button colors the circular border with the current theme accent. The live preview follows the switch, which defaults to on.

Density controls vertical space between replies, prompts and step rows, including nested tool groups. Dot ring and the HTML pages integration have been removed. Legacy Dot ring selections fall back to BB’s working indicator.

Code Themes selects separate light and dark syntax themes for BB diffs, file previews and chat code blocks. Choose BB Default in either list to restore the default for that mode. The live preview follows the current BB mode. Select Picasso in Themes first to edit code colors.
