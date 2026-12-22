import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "../live";
import { buildMockEvents, MOCK_CALENDARS } from "./mock";
import { draftOf, useCalendar } from "./store";
import { forgetEventDraft, recoverEventDraft, rememberEventDraft } from "./unfinished";

vi.mock("../live", async (original) => ({
  ...await original<typeof import("../live")>(),
  LIVE: true,
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));
vi.mock("../store", () => ({ useMail: { getState: () => ({ pushToast: vi.fn() }) } }));
vi.mock("../usage", () => ({ track: vi.fn() }));

const event = buildMockEvents()[0];
const input = draftOf(event);
const state = useCalendar.getState;

beforeEach(() => {
  vi.resetAllMocks();
  useCalendar.setState(useCalendar.getInitialState(), true);
  useCalendar.setState({ calendars: MOCK_CALENDARS, loaded: { from: 0, to: 86400000 } });
});

afterEach(() => vi.unstubAllGlobals());

it("keeps the form open after an unconfirmed save and never resends automatically", async () => {
  const onError = vi.fn();
  vi.mocked(api.post).mockRejectedValueOnce(new Error("offline"));
  vi.mocked(api.get).mockResolvedValueOnce({ events: [] });
  state().newEvent();
  const editor = state().editor;
  state().setPreview(input);
  expect(await state().saveEvent(input, { onError })).toBe(false);
  expect(state().editor).toBe(editor);
  expect(state().preview).toBe(input);
  expect(state().events).toEqual([]);
  expect(onError).toHaveBeenCalledOnce();
  expect(api.post).toHaveBeenCalledOnce();
});

it("keeps the confirmed event if the following refresh fails", async () => {
  const onError = vi.fn();
  vi.mocked(api.post).mockResolvedValueOnce({ event });
  vi.mocked(api.get).mockRejectedValueOnce(new Error("offline"));
  expect(await state().saveEvent(input, { onError })).toBe(true);
  expect(api.get).toHaveBeenCalledOnce();
  expect(state().events).toEqual([event]);
  expect(api.post).toHaveBeenCalledOnce();
  expect(onError).not.toHaveBeenCalled();
});

it("recovers only a new event for its owner with the unfinished guest and reminder", () => {
  const data = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    setItem: (key: string, value: string) => data.set(key, value),
    getItem: (key: string) => data.get(key),
    removeItem: (key: string) => data.delete(key),
  });
  const entry = { draft: input, guest: "guest@", reminder: 15, unconfirmed: true };
  rememberEventDraft("owner", entry);
  rememberEventDraft("owner", { ...entry, eventId: event.id, guest: "" });
  expect(recoverEventDraft("other")).toBeNull();
  expect(recoverEventDraft("owner")).toEqual(entry);
  forgetEventDraft();
  expect(recoverEventDraft("owner")).toBeNull();
  rememberEventDraft("owner", { ...entry, draft: { ...input, start: "invalid" } });
  expect(recoverEventDraft("owner")).toBeNull();
});
