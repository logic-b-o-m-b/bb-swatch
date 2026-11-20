import type { Preferences } from "./preferences";

/** Shared by the live sidebar and the dashboard preview. Parts use em units. */
export function sidebarSpinnerCss(
  s: string,
  kind: Preferences["sidebarLoader"],
  size: number,
  rotationScale = 1,
) {
  const rule = (part: string, css: string) => `${s}${part}{${css}}`;
  const child = (n: number, css: string) => rule(`>i:nth-child(${n})`, css);
  let css =
    rule("", `position:relative;font-size:${size}px;line-height:1;`) +
    rule(">i", "position:absolute;box-sizing:border-box;display:none;");
  switch (kind) {
    case "orbit-duo":
      css +=
        rule("", "animation:cp-spin 1.1s linear infinite") +
        rule(
          ">i:nth-child(-n+2)",
          "display:block;width:.36em;height:.36em;border-radius:50%;background:currentColor;left:.32em;animation:cp-dot-pulse 1.1s ease-in-out infinite",
        ) +
        child(1, "top:0") +
        child(2, "bottom:0;animation-delay:-.55s");
      break;
    case "petals":
      css +=
        rule("", "animation:cp-spin 3s linear infinite") +
        rule(
          ">i",
          "display:block;width:.24em;height:.24em;left:.38em;top:.38em;border-radius:50%;background:currentColor;animation:cp-petal 1.2s ease-in-out infinite",
        );
      [
        "0 -.38em",
        ".33em -.19em",
        ".33em .19em",
        "0 .38em",
        "-.33em .19em",
        "-.33em -.19em",
      ].forEach((pos, i) => {
        css += child(i + 1, `translate:${pos};animation-delay:${-i * 0.2}s`);
      });
      break;
    case "morph":
      css +=
        rule("", "animation:cp-spin 1.6s linear infinite") +
        child(
          1,
          "display:block;inset:.15em;border:.13em solid currentColor;animation:cp-morph 1.6s ease-in-out infinite",
        );
      break;
    case "atom":
      css +=
        rule("", "animation:none") +
        rule(
          ">i:nth-child(-n+2)",
          "display:block;left:0;right:0;top:.29em;height:.42em;border-radius:50%;border:.08em solid currentColor;opacity:.75",
        ) +
        child(1, "rotate:60deg;animation:cp-spin 1.4s linear infinite") +
        child(
          2,
          "rotate:-60deg;animation:cp-spin 1.8s linear infinite reverse",
        ) +
        child(
          3,
          "display:block;width:.3em;height:.3em;left:.35em;top:.35em;border-radius:50%;background:currentColor;animation:cp-dot-pulse .9s ease-in-out infinite",
        );
      break;
    case "counter-rings":
      css +=
        rule("", "animation:none") +
        rule(
          ">i:nth-child(-n+2)",
          "display:block;border-radius:50%;border:.11em solid transparent",
        ) +
        child(
          1,
          "inset:0;border-top-color:currentColor;border-left-color:currentColor;animation:cp-spin 1s linear infinite",
        ) +
        child(
          2,
          "inset:.24em;border-bottom-color:currentColor;border-right-color:currentColor;animation:cp-spin .8s linear infinite reverse,cp-ring-pulse 1.2s ease-in-out infinite",
        );
      break;
    case "radar":
      css +=
        rule("", "animation:none") +
        rule(">i:nth-child(-n+4)", "display:block;border-radius:50%") +
        child(
          1,
          "inset:0;background:conic-gradient(from 0deg,transparent 60%,currentColor);opacity:.85;animation:cp-spin 1.3s linear infinite",
        ) +
        child(2, "inset:0;border:.07em solid currentColor;opacity:.35") +
        child(
          3,
          "width:.26em;height:.26em;left:.37em;top:.37em;background:currentColor",
        ) +
        child(
          4,
          "inset:0;border:.08em solid currentColor;animation:cp-ping 1.3s ease-out infinite",
        );
      break;
  }
  // Scale rotation only; breathing, fading and shape changes keep their tempo.
  const rotationCss = css.replace(
    /(animation:cp-spin )([\d.]+)s/g,
    (_, prefix, seconds) => `${prefix}${Number(seconds) * rotationScale}s`,
  );
  return (
    rotationCss +
    `
@keyframes cp-dot-pulse{0%,100%{transform:scale(.72);opacity:.55}50%{transform:scale(1);opacity:1}}
@keyframes cp-petal{0%,100%{opacity:.18;transform:scale(.6)}40%{opacity:1;transform:scale(1)}}
@keyframes cp-morph{0%,100%{border-radius:18%;scale:.8;opacity:.65}50%{border-radius:50%;scale:1.05;opacity:1}}
@keyframes cp-ring-pulse{0%,100%{opacity:.4;scale:.75}50%{opacity:1;scale:1.1}}
@keyframes cp-ping{0%{transform:scale(.3);opacity:.9}100%{transform:scale(1.15);opacity:0}}`
  );
}

/** Native working labels, excluding loading statuses and tool timeline rows. */
export const chatWorkingRows =
  '[data-thread-window] div.mt-4.min-h-7:has(>span.animate-shine:not([role])),[data-thread-window] [class~="group/timeline-row"]>button.min-h-7:has(.animate-shine):not([data-timeline-row-id] *)';
