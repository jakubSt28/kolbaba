"use client";

import { useEffect, useRef } from "react";

/**
 * Back on Android, the button or the gesture, goes back in the browser's history: with nothing to go
 * back to, the installed app closes. So while anything is open over the main screen (a conversation, a
 * sheet, the drawer, an attachment), one history entry of ours sits on top, and back closes whatever
 * was opened last. In a browser tab the back button does the same, and so does an iPhone's edge swipe.
 *
 * One entry for everything, not one each: screens open and close in the same moment (a conversation
 * replacing the Activity sheet it was tapped in), and history.back() only lands later.
 */

/** Marks our entry. Next.js keeps it: it copies its own state into entries pushed outside its router. */
const MARK = "kolbabaLayer";

export interface HistoryLike {
  readonly state: unknown;
  pushState(data: unknown, unused: string): void;
  back(): void;
}

export interface BackStack {
  /** Something opened over the screen, closed by `close`. Returns what to call once it's gone. */
  open(close: () => void): () => void;
  /** The window's popstate. */
  popped(): void;
}

export function createBackStack(history: HistoryLike, later: (run: () => void) => void = queueMicrotask): BackStack {
  const layers: (() => void)[] = [];
  /** Our own history.back(), whose popstate hasn't come yet. */
  let leaving = false;
  let queued = false;
  const ours = () => !!(history.state as Record<string, unknown> | null)?.[MARK];

  // After a render: everything it opened and closed is counted together, so a swap touches no history.
  const settle = () => {
    queued = false;
    if (leaving) return;
    if (layers.length && !ours()) history.pushState({ ...(history.state as object | null), [MARK]: true }, "");
    else if (!layers.length && ours()) {
      leaving = true;
      history.back();
    }
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    later(settle);
  };

  return {
    open(close) {
      const layer = () => close();
      layers.push(layer);
      schedule();
      return () => {
        const i = layers.indexOf(layer);
        if (i >= 0) layers.splice(i, 1);
        schedule();
      };
    },
    popped() {
      if (leaving) {
        leaving = false;
      } else {
        // The person went back, which took our entry: close what's on top. Anything still open below
        // it gets a new entry.
        layers.pop()?.();
      }
      schedule();
    },
  };
}

let stack: BackStack | null = null;

function browserStack(): BackStack {
  if (!stack) {
    const created = createBackStack(window.history);
    window.addEventListener("popstate", () => created.popped());
    stack = created;
  }
  return stack;
}

/** While `open`, back closes this, with `close`, before anything opened earlier. */
export function useBackButton(open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    return browserStack().open(() => latest.current());
  }, [open]);
}
