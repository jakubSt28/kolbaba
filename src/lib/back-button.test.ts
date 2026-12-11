import { describe, expect, it } from "vitest";
import { createBackStack, type BackStack } from "./back-button";

/** A browser history: pushState is immediate, back() lands later, after the page's microtasks, as in a browser. */
function setup() {
  const entries: unknown[] = [null];
  let index = 0;
  const microtasks: (() => void)[] = [];
  const traversals: (() => void)[] = [];
  const history = {
    get state() {
      return entries[index];
    },
    pushState(data: unknown) {
      entries.splice(index + 1);
      entries.push(data);
      index++;
    },
    back() {
      traversals.push(() => {
        index--;
        stack.popped();
      });
    },
  };
  const stack: BackStack = createBackStack(history, (run) => microtasks.push(run));
  const closed: string[] = [];
  const runMicrotasks = () => {
    while (microtasks.length) microtasks.shift()!();
  };
  return {
    closed,
    /** Something opens; closing it, by back or in the app, takes it off as React's effect cleanup would. */
    open(name: string) {
      const gone = stack.open(() => {
        closed.push(name);
        gone();
      });
      return gone;
    },
    runMicrotasks,
    settle() {
      runMicrotasks();
      while (traversals.length) {
        traversals.shift()!();
        runMicrotasks();
      }
    },
    /** The Android back button. */
    back() {
      index--;
      stack.popped();
    },
    get depth() {
      return index;
    },
    get length() {
      return entries.length;
    },
  };
}

describe("back button", () => {
  it("keeps one entry while anything is open, and back closes what opened last", () => {
    const app = setup();
    app.open("conversation");
    app.settle();
    app.open("attachment");
    app.settle();
    expect(app.depth).toBe(1);

    app.back();
    app.settle();
    expect(app.closed).toEqual(["attachment"]);
    // The conversation is still open, so the next back closes it rather than the app.
    expect(app.depth).toBe(1);

    app.back();
    app.settle();
    expect(app.closed).toEqual(["attachment", "conversation"]);
    expect(app.depth).toBe(0);
  });

  it("takes its entry away when the screen is closed in the app", () => {
    const app = setup();
    const close = app.open("conversation");
    app.settle();
    close();
    app.settle();
    expect(app.depth).toBe(0);
    expect(app.closed).toEqual([]);
  });

  it("leaves history alone when one screen replaces another", () => {
    const app = setup();
    const closeSheet = app.open("activity");
    app.settle();
    closeSheet();
    app.open("conversation");
    app.settle();
    expect([app.depth, app.length]).toEqual([1, 2]);
    app.back();
    app.settle();
    expect(app.closed).toEqual(["conversation"]);
    expect(app.depth).toBe(0);
  });

  it("gives an entry to a screen opened while its own back is still on the way", () => {
    const app = setup();
    const close = app.open("conversation");
    app.settle();
    close();
    app.runMicrotasks();
    app.open("another conversation");
    app.settle();
    expect(app.depth).toBe(1);
    app.back();
    app.settle();
    expect(app.closed).toEqual(["another conversation"]);
  });
});
