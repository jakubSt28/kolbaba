import { afterEach, describe, expect, it, vi } from "vitest";
import { api, mergeThread, sameData } from "./live";
import type { Thread } from "./types";

const thread = (over: Partial<Thread> = {}): Thread => ({
  id: "t1",
  accountId: "a1",
  subject: "Hello",
  unread: true,
  pinned: false,
  folder: "inbox",
  messages: [{ id: "m1", from: { name: "Ann", email: "ann@example.com" }, to: [], date: 1, html: "", snippet: "Hi" }],
  ...over,
});

describe("mergeThread", () => {
  it("keeps the same object when the server says nothing new", () => {
    const prev = thread();
    expect(mergeThread(prev, thread())).toBe(prev);
  });

  it("keeps the same object for a body loaded here that the list doesn't carry", () => {
    const prev = thread({ messages: [{ ...thread().messages[0], html: "<p>Hi</p>", bodyLoaded: true, blockedImages: 0, trackers: [] }] });
    expect(mergeThread(prev, thread())).toBe(prev);
  });

  it("takes the server's copy when something changed", () => {
    const prev = thread();
    const next = mergeThread(prev, thread({ unread: false }));
    expect(next).not.toBe(prev);
    expect(next.unread).toBe(false);
  });
});

describe("sameData", () => {
  it("treats a missing key and an undefined one alike", () => {
    expect(sameData({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(sameData({ a: 1 }, { a: 1, b: undefined })).toBe(true);
    expect(sameData({ a: 1 }, { a: 1, b: null })).toBe(false);
  });

  it("compares arrays by their items", () => {
    expect(sameData([1, { x: 2 }], [1, { x: 2 }])).toBe(true);
    expect(sameData([1, 2], [1, 2, 3])).toBe(false);
    expect(sameData([], {})).toBe(false);
  });
});

describe("api requests", () => {
  const busy = () => new Response(JSON.stringify({ error: "Busy", code: "busy" }), { status: 503, headers: { "content-type": "application/json" } });
  const ok = () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("asks again while the server is busy for a moment", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", fetch);
    const answer = api.get("/api/threads/t1");
    await vi.runAllTimersAsync();
    await expect(answer).resolves.toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("gives up after a few tries and never repeats a POST", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockImplementation(async () => busy());
    vi.stubGlobal("fetch", fetch);
    const get = api.get("/api/bootstrap");
    const settled = get.catch((err) => err);
    await vi.runAllTimersAsync();
    expect(await settled).toMatchObject({ status: 503, code: "busy" });
    expect(fetch).toHaveBeenCalledTimes(4);

    fetch.mockClear();
    await expect(api.post("/api/send", {})).rejects.toMatchObject({ code: "busy" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
