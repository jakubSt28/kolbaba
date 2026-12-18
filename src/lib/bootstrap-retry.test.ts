import { afterEach, describe, expect, it, vi } from "vitest";

/** The network on start: the first answer to /api/bootstrap is a failure. */
const net = vi.hoisted(() => ({ fetchBootstrap: vi.fn(), fetchThreads: vi.fn(async () => ({ threads: [], nextCursor: null })) }));
vi.mock("./live", async (original) => ({
  ...(await original<typeof import("./live")>()),
  LIVE: true,
  fetchBootstrap: net.fetchBootstrap,
  fetchThreads: net.fetchThreads,
  readSnapshot: async () => null,
  claimDevice: async () => false,
  writeSnapshotSoon: () => {},
  api: { get: vi.fn(async () => []), post: vi.fn(async () => ({})), patch: vi.fn(async () => ({})), put: vi.fn(async () => ({})), del: vi.fn(async () => ({})) },
}));

const listeners = new Map<string, () => void>();
const target = { addEventListener: (type: string, fn: () => void) => listeners.set(type, fn), removeEventListener: (type: string) => listeners.delete(type) };
const storage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
vi.stubGlobal("window", { ...target, location: { pathname: "/", search: "" }, localStorage: storage });
vi.stubGlobal("localStorage", storage);
vi.stubGlobal("document", { ...target, visibilityState: "visible" });

const { ApiError } = await import("./live");
const { useMail } = await import("./store");

const boot = { user: { id: "u1", email: "ann@example.com", name: "Ann", avatarUrl: null }, accounts: [], drafts: [], snippets: [], settings: {} };

afterEach(() => vi.useRealTimers());

describe("starting the app", () => {
  it("keeps asking for the mailbox when the first answer fails, and clears the error once it comes", async () => {
    vi.useFakeTimers();
    net.fetchBootstrap.mockRejectedValueOnce(new ApiError("Kolbaba is overloaded for a moment.", 503, "busy")).mockResolvedValueOnce(boot);

    await useMail.getState().init();
    expect(useMail.getState().user).toBeNull();
    expect(useMail.getState().toasts.map((t) => t.message)).toContain("Kolbaba is overloaded for a moment.");
    expect(listeners.has("online")).toBe(true);

    await vi.advanceTimersByTimeAsync(2500);
    expect(net.fetchBootstrap).toHaveBeenCalledTimes(2);
    expect(useMail.getState().user?.id).toBe("u1");
    expect(useMail.getState().toasts.map((t) => t.message)).not.toContain("Kolbaba is overloaded for a moment.");
    expect(listeners.has("online")).toBe(false);
  });
});
