import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "../live";
import { useTasks } from "./store";
import type { TasksPage } from "./types";
import { recoverTasks, rememberTask } from "./unsaved";

vi.mock("../live", async (original) => ({
  ...await original<typeof import("../live")>(),
  LIVE: true,
  api: { get: vi.fn(), post: vi.fn() },
}));

const state = useTasks.getState;
const empty: TasksPage = { tasks: [], lists: [], moreCompleted: false };

beforeEach(() => {
  vi.resetAllMocks();
  useTasks.setState(useTasks.getInitialState(), true);
});

afterEach(() => vi.unstubAllGlobals());

it("keeps a failed submission separate from the next one and retries only once with the same ID", async () => {
  const post = vi.mocked(api.post);
  post.mockRejectedValueOnce(new Error("offline")).mockImplementation(async (_, body) => body);
  const a = state().add({ title: "First", time: "09:00", due: "2099-12-01" });
  const b = state().add({ title: "Second" });
  await vi.waitFor(() => expect(state().submissions).toEqual([{ task: a, saving: false }]));
  expect(state().tasks.map((x) => x.id)).toEqual([b.id]);
  state().retry(a.id);
  state().retry(a.id);
  await vi.waitFor(() => expect(state().submissions).toEqual([]));
  expect(post).toHaveBeenCalledTimes(3);
  expect(post.mock.calls[2]).toEqual(post.mock.calls[0]);
  expect(state().tasks.map((x) => x.id)).toEqual([a.id, b.id]);
});

it("shares the first read and ignores a snapshot taken before a successful add", async () => {
  let resolve!: (page: TasksPage) => void;
  const get = vi.mocked(api.get).mockReturnValueOnce(new Promise<TasksPage>((r) => { resolve = r; }));
  const first = state().init();
  const second = state().init();
  expect(get).toHaveBeenCalledTimes(1);
  vi.mocked(api.post).mockImplementation(async (_, body) => body);
  const task = state().add({ title: "Keep me" });
  await vi.waitFor(() => expect(state().tasks).toHaveLength(1));
  get.mockResolvedValueOnce({ ...empty, tasks: [task] });
  resolve(empty);
  await Promise.all([first, second]);
  expect(get).toHaveBeenCalledTimes(2);
  expect(state().tasks).toEqual([task]);
});

it("recovers only the owner's unsaved task and clears it when a retry of the initial load finds it", async () => {
  const data: Record<string, string> = {};
  vi.stubGlobal("localStorage", Object.assign(data, {
    getItem: (key: string) => data[key],
    setItem: (key: string, value: string) => { data[key] = value; },
    removeItem: (key: string) => { delete data[key]; },
  }));
  vi.mocked(api.post).mockRejectedValueOnce(new Error("lost response"));
  const task = state().add({ title: "Recover" });
  await vi.waitFor(() => expect(state().submissions[0].saving).toBe(false));
  rememberTask("owner", task);
  useTasks.setState({ submissions: [] });
  state().recover("other");
  expect(state().submissions).toEqual([]);
  state().recover("owner");
  expect(state().submissions).toEqual([{ task, saving: false }]);
  vi.mocked(api.get).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ...empty, tasks: [task] });
  await state().init();
  expect(state().loadFailed).toBe(true);
  await state().refresh();
  expect(state().loadFailed).toBe(false);
  expect(state().submissions).toEqual([]);
  expect(recoverTasks("owner")).toEqual([]);
  expect(state().tasks).toEqual([task]);
});
