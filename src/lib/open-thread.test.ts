import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Thread } from "./types";

/** The network, held back until a test lets the conversation arrive. */
const net = vi.hoisted(() => ({ fetchThread: vi.fn(), patchThread: vi.fn(async () => ({ ok: true })) }));
vi.mock("./live", async (original) => ({
  ...(await original<typeof import("./live")>()),
  LIVE: true,
  fetchThread: net.fetchThread,
  patchThread: net.patchThread,
}));

const { ApiError } = await import("./live");
const { buildThreads } = await import("./mock-data");
const { useMail } = await import("./store");

const ID = "t-from-notification";
/** As the server sends a whole conversation: its bodies included. */
const arrived = (): Thread => {
  const t = buildThreads()[0];
  return { ...t, id: ID, unread: true, messages: t.messages.map((m) => ({ ...m, bodyLoaded: true })) };
};

/** A fetch that answers only when the test says so. */
function heldFetch() {
  let answer!: (t: Thread) => void;
  let fail!: (err: Error) => void;
  net.fetchThread.mockImplementationOnce(() => new Promise<Thread>((res, rej) => ((answer = res), (fail = rej))));
  return { answer: (t: Thread) => answer(t), fail: (err: Error) => fail(err) };
}

const openTab = () => {
  const s = useMail.getState();
  return s.tabs.find((t) => t.id === s.activeTabId);
};

beforeEach(() => {
  net.fetchThread.mockReset();
  net.patchThread.mockClear();
  useMail.setState({ threads: {}, tabs: [], activeTabId: null, selectedId: null });
});

describe("opening a conversation that isn't here yet (a notification, a link)", () => {
  it("shows it at once, before the network answers, and marks it read when it arrives", async () => {
    const fetch = heldFetch();
    const opening = useMail.getState().openThreadById(ID);

    expect(openTab()).toMatchObject({ kind: "thread", threadId: ID });
    expect(useMail.getState().threads[ID]).toBeUndefined();

    fetch.answer(arrived());
    await opening;
    expect(useMail.getState().threads[ID]?.unread).toBe(false);
    expect(net.patchThread).toHaveBeenCalledWith(ID, { unread: false });
    expect(net.fetchThread).toHaveBeenCalledTimes(1);
  });

  it("stays closed when the user went back while it loaded, and stays unread", async () => {
    const fetch = heldFetch();
    const opening = useMail.getState().openThreadById(ID);
    useMail.getState().closeTab(openTab()!.id);

    fetch.answer(arrived());
    await opening;
    expect(openTab()).toBeUndefined();
    expect(useMail.getState().threads[ID]?.unread).toBe(true);
    expect(net.patchThread).not.toHaveBeenCalled();
  });

  it("closes again when the conversation is gone", async () => {
    const fetch = heldFetch();
    const opening = useMail.getState().openThreadById(ID);
    fetch.fail(new ApiError("Not found", 404));
    await opening;
    expect(useMail.getState().tabs).toEqual([]);
  });

  it("stays open with Try again when the network fails", async () => {
    const fetch = heldFetch();
    const opening = useMail.getState().openThreadById(ID);
    fetch.fail(new ApiError("Offline", 0));
    await opening;
    expect(openTab()).toMatchObject({ kind: "thread", threadId: ID });
    expect(useMail.getState().threads[ID]).toBeUndefined();
  });
});
