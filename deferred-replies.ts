const messageColumn = "[data-message-column]";
const timelineRow = "[data-timeline-row-id]";
const threadWindow = "[data-thread-window]";
const pendingAttribute = "data-cp-deferred-reply";

interface Fiber {
  alternate: Fiber | null;
  child: Fiber | null;
  sibling: Fiber | null;
  return: Fiber | null;
  stateNode: { current?: Fiber } | null;
  memoizedProps?: { id?: string; streaming?: boolean };
}

// BB 0.50 passes streaming state to its assistant message component without
// reflecting it in the DOM. Read the committed props without mutating React.
// A shared subtree can appear in both copies of its parent's child list.
function isCommitted(fiber: Fiber, seen = new Set<Fiber>()): boolean {
  if (seen.has(fiber)) return false;
  seen.add(fiber);
  const parent = fiber.return;
  if (!parent) return fiber.stateNode?.current === fiber;
  for (const candidate of [parent, parent.alternate]) {
    for (let child = candidate?.child; child; child = child.sibling) {
      if (child === fiber && candidate && isCommitted(candidate, seen)) return true;
    }
  }
  return false;
}

function isStreaming(column: Element) {
  const row = column.closest(timelineRow);
  if (!row?.closest(threadWindow)) return false;
  const key = Object.keys(column).find((key) => key.startsWith("__reactFiber$"));
  if (!key) return false;
  const fiber = (column as unknown as Record<string, Fiber>)[key].return;
  const committed = [fiber, fiber?.alternate].find(
    (candidate) => candidate && isCommitted(candidate),
  );
  const props = committed?.memoizedProps;
  return props?.id === row.getAttribute("data-timeline-row-id") && props?.streaming === true;
}

export function mountDeferredReplies() {
  const pending = new Set<Element>();
  let completionCheck: number | undefined;

  function refresh(columns: Iterable<Element>) {
    for (const column of columns) {
      const hide = column.isConnected && isStreaming(column);
      column.toggleAttribute(pendingAttribute, hide);
      if (hide) pending.add(column);
      else pending.delete(column);
    }

    // Some completions reuse all the visible Markdown and leave the DOM intact.
    // Only check in the background while there is a hidden reply to release.
    if (pending.size && completionCheck === undefined) {
      completionCheck = window.setInterval(() => refresh(pending), 100);
    } else if (!pending.size && completionCheck !== undefined) {
      window.clearInterval(completionCheck);
      completionCheck = undefined;
    }
  }

  const observer = new MutationObserver((records) => {
    const columns = new Set(pending);
    for (const record of records) {
      const target = record.target instanceof Element
        ? record.target
        : record.target.parentElement;
      const column = target?.closest(messageColumn);
      if (column) {
        columns.add(column);
        continue;
      }
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.matches(messageColumn)) columns.add(node);
        else for (const column of node.querySelectorAll(messageColumn)) columns.add(column);
      }
    }
    refresh(columns);
  });

  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
  refresh(document.querySelectorAll(`${threadWindow} ${timelineRow} ${messageColumn}`));
  return () => {
    observer.disconnect();
    window.clearInterval(completionCheck);
    for (const column of pending) column.removeAttribute(pendingAttribute);
  };
}
