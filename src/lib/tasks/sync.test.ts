import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { buildMockLists, buildMockTasks } from "./mock";
import { api } from "../live";
import { useTaskDraft, useTasks, watchTaskDraft } from "./store";
import type { TasksPage } from "./types";
import { recoverDraft, rememberDraft, recoverTasks, rememberTask, rememberText, recoverText, clearUnsavedTasks } from "./unsaved";

vi.mock("../live", async (original) => ({
  ...await original<typeof import("../live")>(),
  LIVE: true,
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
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

it("reports an email task only once the server responds and keeps the link on failure", async () => {
  const notes = '<p><a href="https://mail.example.com/?thread=thr_demo">Open conversation</a></p>';
  const report = vi.fn();
  vi.mocked(api.post).mockRejectedValueOnce(new Error("offline")).mockImplementation(async (_, body) => body);
  const first = state().add({ title: "Check agenda", notes }, report);
  expect(report).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(report).toHaveBeenCalledWith(null));
  expect(state().submissions[0].task).toEqual(first);
  state().retry(first.id);
  await vi.waitFor(() => expect(state().tasks[0]).toMatchObject({ notes, id: first.id }));
  const second = state().add({ title: "Confirm date", notes }, report);
  await vi.waitFor(() => expect(report).toHaveBeenCalledWith(expect.objectContaining({ id: second.id, notes })));
  expect(state().lastAdded).toBeNull();
});

it("retains text after an offline failure, merges later edits and retries only the changed fields", async () => {
  const task = buildMockTasks()[0];
  const patch = vi.mocked(api.patch).mockRejectedValueOnce(new Error("offline"));
  useTasks.setState({ ready: true, tasks: [task] });
  state().update(task.id, { title: "Draft" });
  await vi.waitFor(() => expect(state().textEdits[task.id]?.status).toBe("failed"));
  state().update(task.id, { title: "Final title" });
  vi.mocked(api.get).mockResolvedValueOnce({ ...empty, tasks: [{ ...task, priority: 1 }] });
  await state().refresh();
  expect(state().tasks[0]).toMatchObject({ title: "Final title", priority: 1 });
  expect(patch).toHaveBeenCalledTimes(1);
  patch.mockResolvedValueOnce({ ...task, title: "Final title" });
  state().retryText(task.id);
  state().retryText(task.id);
  await vi.waitFor(() => expect(state().textEdits).toEqual({}));
  expect(patch).toHaveBeenCalledTimes(2);
  expect(patch).toHaveBeenLastCalledWith(`/api/tasks/${task.id}`, { title: "Final title", expectedText: { title: task.title } });
});

it("keeps the newest local text when the previous write finishes late", async () => {
  const task = buildMockTasks()[0];
  useTasks.setState({ ready: true, tasks: [task] });
  let finish!: (value: unknown) => void;
  const patch = vi.mocked(api.patch).mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValueOnce({ ...task, title: "Third" });
  state().update(task.id, { title: "First" });
  state().update(task.id, { title: "Second" });
  state().update(task.id, { title: "Third" });
  finish({ ...task, title: "First" });
  await vi.waitFor(() => expect(state().textEdits).toEqual({}));
  expect(patch).toHaveBeenCalledTimes(2);
  expect(patch).toHaveBeenLastCalledWith(`/api/tasks/${task.id}`, { title: "Third", expectedText: { title: "First" } });
  expect(state().tasks[0].title).toBe("Third");
});

function mockSession() {
  const data: Record<string, string> = {};
  vi.stubGlobal("sessionStorage", Object.assign(data, {
    getItem: (key: string) => data[key],
    setItem: (key: string, value: string) => { data[key] = value; },
    removeItem: (key: string) => { delete data[key]; },
  }));
  return data;
}

it("restores quick entry separately from mail drafts and clears each after submission", () => {
  mockSession();
  const draft = {
    text: "Water the plants tomorrow", literalEnding: "tomorrow", priority: 2 as const, listId: buildMockLists()[0].id,
    date: { due: "2027-01-03", time: "09:00", repeat: "FREQ=WEEKLY" },
  };
  rememberDraft("owner", draft);
  rememberDraft("owner", { ...draft, text: "Read this" }, "thread");
  expect(recoverDraft("another")).toBeNull();
  expect(recoverDraft("owner", "another")).toBeNull();
  const stop = watchTaskDraft("owner");
  try {
    expect(useTaskDraft.getState()).toEqual(draft);
    useTaskDraft.setState({ text: "Changed" });
    expect(recoverDraft("owner")).toEqual({ ...draft, text: "Changed" });
    useTaskDraft.setState({ text: "" }, true);
    expect(recoverDraft("owner")).toBeNull();
    expect(recoverDraft("owner", "thread")?.text).toBe("Read this");
    rememberDraft("owner", null, "thread");
    expect(recoverDraft("owner", "thread")).toBeNull();
    useTaskDraft.setState(draft);
    rememberDraft("owner", draft, "thread");
    clearUnsavedTasks();
    expect(recoverDraft("owner")).toBeNull();
    expect(recoverDraft("owner", "thread")).toBeNull();
  } finally {
    stop();
    useTaskDraft.setState({ text: "" }, true);
  }
});

it("ignores broken task drafts and tolerates blocked session storage", () => {
  const data = mockSession();
  const draft = { text: "Call", date: { due: "2027-02-31", time: null, repeat: null } };
  rememberDraft("owner", draft);
  expect(recoverDraft("owner")).toBeNull();
  const key = Object.keys(data).find((key) => typeof data[key] === "string")!;
  data[key] = "{";
  expect(recoverDraft("owner")).toBeNull();
  vi.stubGlobal("sessionStorage", undefined);
  expect(() => rememberDraft("owner", draft)).not.toThrow();
  expect(recoverDraft("owner")).toBeNull();
});

it("recovers only this account's notes after a reload and blocks retry on a conflicting edit", async () => {
  const task = buildMockTasks()[0];
  mockSession();
  rememberText("owner", task.id, {
    base: { title: task.title, notes: task.notes }, changes: { notes: "<p>Mine</p>" }, status: "saving",
  });
  expect(recoverText("other")).toEqual({});
  state().recover("owner");
  expect(state().textEdits[task.id].status).toBe("failed");
  vi.mocked(api.get).mockResolvedValueOnce({ ...empty, tasks: [{ ...task, notes: "<p>Other version</p>" }] });
  await state().init();
  expect(state().tasks[0].notes).toBe("<p>Mine</p>");
  expect(state().textEdits[task.id].status).toBe("conflict");
  state().retryText(task.id);
  expect(api.patch).not.toHaveBeenCalled();
  vi.mocked(api.get).mockResolvedValueOnce({ ...empty, tasks: [{ ...task, notes: "<p>Other version</p>" }] });
  vi.mocked(api.post).mockImplementation(async (_, body) => body);
  state().copyText(task.id);
  await vi.waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/tasks", expect.objectContaining({
    title: task.title, due: task.due, priority: task.priority, notes: "<p>Mine</p>", repeat: null,
  })));
  expect(state().tasks.find((x) => x.id === task.id)?.notes).toBe("<p>Other version</p>");
  clearUnsavedTasks();
  expect(recoverText("owner")).toEqual({});
});

it("retries a corrected task with the same ID and link, keeping the next task intact", async () => {
  const post = vi.mocked(api.post).mockRejectedValueOnce(new Error("offline")).mockImplementation(async (_, body) => body);
  const a = state().add({ title: "First", notes: '<p><a href="https://mail.example.com/?thread=demo">Open</a></p>' });
  const b = state().add({ title: "Second" });
  await vi.waitFor(() => expect(state().submissions[0].saving).toBe(false));
  const corrected = { ...a, title: "Corrected", listId: buildMockLists()[0].id, priority: 3 as const, due: "2027-01-03", time: "09:00" };
  state().retry(a.id, corrected);
  state().retry(a.id, corrected);
  await vi.waitFor(() => expect(state().submissions).toEqual([]));
  expect(post).toHaveBeenCalledTimes(3);
  expect(state().tasks[0]).toMatchObject({ title: "Corrected", id: a.id, notes: a.notes, time: "09:00", priority: 3, listId: corrected.listId });
  expect(state().tasks[1].id).toBe(b.id);
});

it("keeps a correction if the first write succeeded and only its response got lost", async () => {
  const post = vi.mocked(api.post).mockRejectedValueOnce(new Error("lost response"));
  const original = state().add({ title: "Agenda" });
  await vi.waitFor(() => expect(state().submissions[0].saving).toBe(false));
  const corrected = { ...original, due: "2027-02-01" };
  post.mockResolvedValueOnce(original).mockImplementation(async (_, body) => body);
  state().retry(original.id, corrected);
  await vi.waitFor(() => expect(state().submissions[0].conflict).toBe(true));
  vi.mocked(api.get).mockResolvedValueOnce({ ...empty, tasks: [original] });
  await state().refresh();
  expect(state().tasks).toEqual([original]);
  expect(state().submissions[0].task).toEqual(corrected);
  expect(post).toHaveBeenCalledTimes(2);
  state().copySubmission(original.id);
  state().copySubmission(original.id);
  await vi.waitFor(() => expect(state().submissions).toEqual([]));
  expect(post).toHaveBeenCalledTimes(3);
  expect(state().tasks[0].id).not.toBe(original.id);
  expect(state().tasks[0].due).toBe(corrected.due);
  expect(state().tasks[1]).toEqual(original);
});

it("does not lose an edit when refresh confirms the original while editing", async () => {
  const post = vi.mocked(api.post).mockRejectedValueOnce(new Error("lost response"));
  const task = state().add({ title: "First" });
  await vi.waitFor(() => expect(state().submissions[0].saving).toBe(false));
  vi.mocked(api.get).mockResolvedValueOnce({ ...empty, tasks: [task] });
  await state().refresh();
  expect(state().submissions).toEqual([]);
  state().retry(task.id, { ...task, title: "Edited" });
  expect(post).toHaveBeenCalledOnce();
  expect(state().submissions[0]).toMatchObject({ conflict: true, task: { title: "Edited" } });
});
