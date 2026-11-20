---
name: picasso
description: Inspect or reset the installed Picasso appearance plugin, or explain where its chat styling and scrollbar options live.
---

Open Picasso from BB’s navigation rail for Themes, Code Themes, Typography, Chat, Sidebar, Steps, Rich text and Scrollbar. Choices save across windows. Sidebar contains Spinner in sidebar and Sidebar loader. Chat and the sidebar use independent spinner styles and share the size selected in Chat. Scrollbar contains Always show chat scrollbar plus Inactive opacity and Active opacity (each 0–100%); hovering over the scrollbar, keyboard focus and dragging use the active value (100% by default).

Read preferences with `bb picasso show`. Reset plugin appearance preferences only when requested with `bb picasso reset`. Theme choices, completed-turn grouping are BB settings and survive this reset.

The command palette offers Picasso styling and scrollbar toggles, density cycling and prompt navigation. Disable the appearance layer with Restyle BB chat; disable the whole plugin with `bb plugin disable picasso`. No provider transcript is rewritten. DOM styling may need maintenance after BB updates. The README records the mapping to Paseo and remaining differences.

Choose Picasso in BB Settings → Appearance to use the saved variant. Picasso → Themes lists 14 variants adapted from the CodeFactory dashboard. Selecting a variant saves it and activates Picasso in BB and switches BB and its code theme to the matching light or dark mode. Use custom colors is below the variants. Enable it to edit the accent and other palette colors. An edited accent is remembered per variant automatically. Reset to theme default appears only when the accent differs and restores the palette accent. The Chat gradients switch controls the original CodeFactory gradients behind the transcript and composer. Theme controls are available when Picasso is active.

Rich text contains File links (BB default / Theme accent / Custom color) and Table rounding (0–24px). File link color is a Themes → Custom colors picker (shown with Use custom colors), remembered per variant; editing it switches File links to Custom color. A compact contrast line under the theme list always shows text, accent and file link contrast. Steps → Smaller tool text changes native BB labels from 14px to 12px; it does not merge rows. Focusing a control scrolls the right-hand preview to its example.

Chat → Agent replies → Show replies after generation displays each assistant reply when BB stops streaming it. The switch defaults to off.

Chat → Navigation → Accent border on scroll-to-latest button colors the circular border with the current theme accent. The live preview follows the switch, which defaults to on.

Density controls vertical space between replies, prompts and step rows, including nested tool groups. Dot ring and the HTML pages integration have been removed. Legacy Dot ring selections fall back to BB’s working indicator.

Code Themes selects separate light and dark syntax themes for BB diffs, file previews and chat code blocks. Choose BB Default in either list to restore the default for that mode. The live preview follows the current BB mode. Select Picasso in Themes first to edit code colors.
