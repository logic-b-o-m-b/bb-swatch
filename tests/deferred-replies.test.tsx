// @vitest-environment jsdom
import { useMemo } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { defaults } from "../preferences";
import { mountAppearance } from "../dom";

function AssistantMessage({ text }: { id: string; streaming: boolean; text: string }) {
  return useMemo(() => <div data-message-column="">{text}</div>, [text]);
}

it("holds only streaming assistant replies and releases them on completion or when disabled", async () => {
  vi.useFakeTimers();
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = (streaming: boolean, text: string) => flushSync(() => root.render(
    <section data-thread-window="">
      <div data-timeline-row-id="prompt"><div data-message-column="">Prompt</div></div>
      <div data-timeline-row-id="previous">
        <AssistantMessage id="previous" streaming={false} text="Earlier reply" />
      </div>
      <div data-timeline-row-id="tool"><button>Tool output</button></div>
      <div data-timeline-row-id="reply">
        <AssistantMessage id="reply" streaming={streaming} text={text} />
      </div>
    </section>,
  ));
  render(true, "Partial");
  const appearance = mountAppearance({ ...defaults, deferAssistantReplies: true });
  const reply = container.querySelector('[data-timeline-row-id="reply"] [data-message-column]')!;
  const hidden = () => container.querySelectorAll("[data-cp-deferred-reply]");
  try {
    expect([...hidden()]).toEqual([reply]);
    expect(getComputedStyle(reply).display).toBe("none");

    render(true, "Complete reply");
    await Promise.resolve();
    expect([...hidden()]).toEqual([reply]);

    render(false, "Complete reply");
    await vi.advanceTimersByTimeAsync(100);
    expect(hidden()).toHaveLength(0);
    expect(getComputedStyle(reply).display).not.toBe("none");
    expect(reply.textContent).toBe("Complete reply");

    render(true, "Another partial reply");
    await Promise.resolve();
    expect([...hidden()]).toEqual([reply]);
    appearance.update(defaults);
    expect(hidden()).toHaveLength(0);
  } finally {
    appearance.dispose();
    flushSync(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  }
});
