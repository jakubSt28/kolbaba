"use client";

import { create } from "zustand";
import { t, tn } from "../i18n";
import { api, ApiError, LIVE } from "../live";
import { useMail } from "../store";
import { track } from "../usage";
import { dayFrom, dropPlace, droppedInto, dueLabel, sortKeepsHand, splitEmoji, topOrder, type TaskSection } from "./logic";
import { buildMockLists, buildMockTasks } from "./mock";
import { cleanRule, nextDue } from "./repeat";
import { forgetTask, recoverDraft, rememberDraft, recoverTasks, rememberTask, rememberText, recoverText, type TextEdit } from "./unsaved";
import { newListId, newTaskId, type Task, type TaskList, type TaskPatch, type TaskSort, type TaskView, type TasksPage } from "./types";

/**
 * The tasks' own store, beside the mail's and the calendar's. Every change shows at once and goes
 * to the server behind it; the changes of one task go one after another, so a task can be written
 * in while the server is still saving it.
 */

export interface QuickDraft {
  text: string;
  description?: string;
  literalEnding?: string;
  date?: Pick<Task, "due" | "time" | "repeat">;
  priority?: Task["priority"];
  listId?: string | null;
}

// Keep typing independent of every row subscribed to the task list.
export const useTaskDraft = create<QuickDraft>(() => ({ text: "" }));

let draftOwner: string | undefined;

export function watchTaskDraft(owner: string) {
  if (draftOwner !== owner) {
    const current = useTaskDraft.getState();
    if (draftOwner || (!current.text && !current.description && !current.date && !current.priority && current.listId === undefined)) {
      useTaskDraft.setState(recoverDraft(owner) ?? { text: "" }, true);
    } else rememberDraft(owner, current);
    draftOwner = owner;
  }
  return useTaskDraft.subscribe((draft) => rememberDraft(owner, draft));
}

type Submission = { task: Task; saving: boolean; reason?: string; conflict?: boolean };

// A retried POST may return the earlier version if the first response was lost.
// Compare the editable fields before dropping the local correction.
function matchesSubmission(saved: Task, local: Task) {
  return saved.title === local.title.replace(/\s+/g, " ").trim()
    && saved.due === local.due && saved.time === local.time && saved.repeat === cleanRule(local.repeat)
    && saved.priority === local.priority && saved.listId === local.listId;
}

function reconcile(submissions: Submission[], tasks: Task[]): Submission[] {
  if (!submissions.length) return submissions;
  const known = new Map(tasks.map((task) => [task.id, task]));
  const remaining: Submission[] = [];
  for (const entry of submissions) {
    const saved = known.get(entry.task.id);
    if (!saved) remaining.push(entry);
    else if (!matchesSubmission(saved, entry.task)) remaining.push({ ...entry, conflict: true });
    else forgetTask(entry.task.id);
  }
  return remaining;
}

interface TasksState {
  loadFailed: boolean;
  submissions: Submission[];
  lastAdded: { id: string; until: number } | null;
  textEdits: Record<string, TextEdit>;
  retryText: (id: string) => void;
  discardText: (id: string) => void;
  copyText: (id: string) => void;
  recover: (owner: string) => void;
  retry: (id: string, correction?: Task) => void;
  copySubmission: (id: string) => void;
  discard: (id: string) => void;
  /** Loaded (the prototype is from the start). */
  ready: boolean;
  tasks: Task[];
  /** The categories (lists of tasks), in their order. */
  lists: TaskList[];
  /** Older completed tasks wait on the server. */
  moreCompleted: boolean;
  loadingMore: boolean;
  view: TaskView;
  /** Categories picked in the sidebar: the view shows only their tasks. Empty: every task. */
  filter: string[];
  /** The task open in the details. */
  selectedId: string | null;
  /** Tasks picked for changing several at once: a long press on a phone, ⌘/Ctrl- or Shift-click on a computer. */
  checked: string[];
  /** Where a Shift-click's range starts: the task picked last. */
  checkAnchor: string | null;
  sorts: Partial<Record<TaskView, TaskSort>>;
  /** Sections folded away or opened, by `view:section`; not here means as they start. */
  folded: Record<string, boolean>;
  /** Goes up when "New task" asks the quick-add line to take the keyboard. */
  addFocus: number;

  init: () => Promise<void>;
  /** Again from the server, unless something here is still on its way there. */
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  setView: (view: TaskView) => void;
  /** A list in or out of the filter; `only` picks it alone (or, when it's the only one already, none). */
  toggleFilter: (id: string, only?: boolean) => void;
  clearFilter: () => void;
  select: (id: string | null) => void;
  toggleChecked: (id: string) => void;
  setChecked: (ids: string[]) => void;
  /**
   * A click with a key held, as in the mail: ⌘/Ctrl picks one more task or drops it, Shift picks every task
   * from the one picked last to this one. `order` is the tasks on screen from top to bottom.
   */
  check: (id: string, mode: "toggle" | "range", order: string[]) => void;
  /** The same change to several tasks (a day, a priority, a category): one note to undo it all. */
  updateMany: (ids: string[], patch: BulkPatch) => void;
  /** Done, or not done again, all at once: one note to undo them all. */
  completeMany: (ids: string[], done: boolean) => void;
  removeMany: (ids: string[]) => void;
  add: (input: Partial<Omit<Task, "id">> & { title: string }, onResult?: (task: Task | null) => void) => Task;
  update: (id: string, patch: TaskPatch) => void;
  complete: (id: string, done: boolean) => void;
  remove: (id: string) => void;
  restore: (id: string) => void;
  deleteTrashed: (ids: string[]) => void;
  emptyTrash: (ids: string[]) => void;
  /** Dropped into a section, before `beforeId` (or at its end): its place, and what the section gives it (a day, a priority). */
  place: (id: string, section: TaskSection, beforeId: string | null) => void;
  setSort: (view: TaskView, sort: TaskSort) => void;
  setFolded: (key: string, folded: boolean) => void;
  focusAdd: () => void;
  /** A new category at the end ("🏡 Garden": the emoji goes in place of its icon). */
  addList: (name: string) => TaskList;
  renameList: (id: string, name: string) => void;
  /** An emoji or a picture of the user's own in place of the list's icon; both null: the plain icon. */
  setListIcon: (id: string, icon: { emoji: string | null; image: string | null }) => void;
  /** One place up or down among the categories. */
  stepList: (id: string, delta: -1 | 1) => void;
  /** A category's open tasks go to Trash. */
  deleteList: (id: string) => void;
  /** A TickTick backup: what came over, or an error's message. */
  importTickTick: (csv: string) => Promise<{ tasks: number; lists: number; skipped: number } | string>;
}

/** What can change on several tasks at once. */
export type BulkPatch = Pick<TaskPatch, "due" | "time" | "repeat" | "priority" | "listId">;

/** What a right-click or a drag on a task acts on: every picked task when it's one of several picked, else the task alone. */
export const pickedWith = (id: string) => {
  const { checked } = useTasks.getState();
  return checked.length > 1 && checked.includes(id) ? checked : [id];
};

const VIEW_KEY = "kolbaba.tasks.view";
const SORT_KEY = "kolbaba.tasks.sort";
const FOLD_KEY = "kolbaba.tasks.folded";
const FILTER_KEY = "kolbaba.tasks.filter";

const VIEWS: TaskView[] = ["today", "next7", "inbox", "completed", "trash"];
/** The lists of a filter that are still there (one may have gone since, on another device). */
const knownFilter = (filter: string[], lists: TaskList[]) => filter.filter((id) => lists.some((l) => l.kind === "list" && l.id === id));

const readJson = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};

export const sortOf = (sorts: Partial<Record<TaskView, TaskSort>>, view: TaskView): TaskSort => sorts[view] ?? "date";

/** Tasks can be put in order by dragging them: in an open section, sorted any way but by title (dropPlace keeps them where the sort lets them be). */
export const canReorder = (sorts: Partial<Record<TaskView, TaskSort>>, view: TaskView, section: TaskSection) =>
  !section.done && sortKeepsHand(sortOf(sorts, view)) && view !== "completed" && view !== "trash";

/** How a section starts: what's done folds away in the Inbox, and shows in Today and the 7 days. */
export const isFolded = (folded: Record<string, boolean>, view: TaskView, section: TaskSection) =>
  folded[`${view}:${section.key}`] ?? (!!section.done && view === "inbox");

/** The categories in their order (folders, which older versions had, are left out: categories are one level). */
export const categoriesOf = (lists: TaskList[]) => lists.filter((l) => l.kind === "list").sort((a, b) => a.order - b.order);

const toast = (message: string, undo?: () => void) => useMail.getState().pushToast({ message, undo });

/** Each task's requests, one after another. */
const queues = new Map<string, Promise<unknown>>();
/** Changes made here since the app started, and how many are still on their way. */
let edits = 0;
let pending = 0;

function send(id: string, request: () => Promise<unknown>, onError: () => void) {
  if (!LIVE) return;
  pending++;
  const next = (queues.get(id) ?? Promise.resolve())
    .then(request)
    .catch((err) => {
      const offline = err instanceof ApiError && err.code === "offline";
      useMail.getState().pushToast({
        icon: offline ? "wifi-off" : "error",
        message: offline ? t("You seem to be offline. Try again.") : (err as Error).message || t("That didn't work. Try again."),
      });
      onError();
    })
    .finally(() => {
      pending--;
      if (queues.get(id) === next) queues.delete(id);
    });
  queues.set(id, next);
}

/** What a change does to the task here, before the server says the same. */
function applied(task: Task, patch: TaskPatch): Task {
  const { completed, deleted, ...rest } = patch;
  const next = { ...task, ...rest };
  delete (next as TaskPatch).doneId;
  if (rest.due === null) {
    next.time = null;
    next.repeat = null;
  }
  if (completed !== undefined) next.completedAt = completed ? (task.completedAt ?? Date.now()) : null;
  if (deleted !== undefined) next.deletedAt = deleted ? (task.deletedAt ?? Date.now()) : null;
  return next;
}

export const useTasks = create<TasksState>()((set, get) => {
  const patchLocal = (id: string, patch: TaskPatch) => {
    edits++;
    set((s) => ({ tasks: s.tasks.map((x) => (x.id === id ? applied(x, patch) : x)) }));
  };
  // A stale response must never replace a more recent change, even on the first load.
  const resync = () => {
    edits++;
    void load().catch(() => set({ loadFailed: true }));
  };
  let loading: Promise<void> | undefined;
  const load = () => {
    if (!LIVE) return Promise.resolve();
    if (loading) return loading;
    set({ loadFailed: false });
    const read = async () => {
      for (;;) {
        if (pending) await Promise.all(queues.values());
        const started = edits;
        const page = await api.get<TasksPage>("/api/tasks");
        if (edits !== started || pending) continue;
        const filter = knownFilter(get().filter, page.lists);
        if (filter.length !== get().filter.length) writeJson(FILTER_KEY, filter);
        const submissions = reconcile(get().submissions, page.tasks);
        const tasks = page.tasks.map((task) => {
          const edit = get().textEdits[task.id];
          if (!edit) return task;
          const fields = Object.keys(edit.changes) as (keyof TextEdit["changes"])[];
          if (fields.every((field) => task[field] === edit.changes[field])) {
            keepText(task.id, undefined);
            return task;
          }
          if (fields.some((field) => task[field] !== edit.base[field] && task[field] !== edit.changes[field])) {
            keepText(task.id, { ...edit, base: { title: task.title, notes: task.notes }, status: "conflict" });
          }
          return { ...task, ...edit.changes };
        });
        set({ tasks, lists: page.lists, moreCompleted: page.moreCompleted, ready: true, filter, submissions });
        return;
      }
    };
    loading = read().finally(() => { loading = undefined; });
    return loading;
  };

  // Keep each submission separate until acknowledged. A failed A cannot clear a later B,
  // and a lost response can be retried safely (createTask returns the existing ID).
  const submit = async (task: Task, showInList = true): Promise<Task | null> => {
    const { id, title, notes, priority, due, time, order, listId, repeat } = task;
    if (LIVE) {
      rememberTask(useMail.getState().user?.id, task);
      set((s) => ({ submissions: [{ task, saving: true }, ...s.submissions.filter((x) => x.task.id !== id)] }));
    }
    try {
      const saved = LIVE ? await api.post<Task>("/api/tasks", { id, title, notes, priority, due, time, order, listId, repeat }) : task;
      // A refresh may already have confirmed this ID and the user may have edited it.
      if (LIVE && !get().submissions.some((x) => x.task.id === id)) return get().tasks.find((x) => x.id === id) ?? null;
      edits++;
      if (LIVE && !matchesSubmission(saved, task)) {
        set((s) => ({
          tasks: s.tasks.some((x) => x.id === id) ? s.tasks : [saved, ...s.tasks],
          submissions: s.submissions.map((entry) => entry.task.id === id ? { task, saving: false, conflict: true } : entry),
        }));
        return null;
      }
      if (LIVE) forgetTask(id);
      set((s) => ({
        tasks: [saved, ...s.tasks.filter((x) => x.id !== id)],
        submissions: s.submissions.filter((x) => x.task.id !== id),
        lastAdded: showInList ? { id, until: Date.now() + 6500 } : null,
      }));
      return saved;
    } catch (err) {
      const known = get().tasks.find((x) => x.id === id);
      if (known) {
        set((s) => ({ submissions: reconcile(s.submissions.map((entry) => entry.task.id === id ? { task, saving: false } : entry), [known]) }));
        return matchesSubmission(known, task) ? known : null;
      }
      const reason = err instanceof ApiError && err.status > 0 ? err.message : undefined;
      set((s) => ({ submissions: s.submissions.map((x) => x.task.id === id ? { task, saving: false, reason } : x) }));
      return null;
    }
  };

  // Every item returns its own inverse, so Undo also covers mixed selections.
  const finishTask = (task: Task) => {
    const { id } = task;
    const next = task.repeat && task.due ? nextDue(task.due, task.repeat, dayFrom(new Date(), 0)) : null;
    if (!next) {
      get().update(id, { completed: true });
      return { next: null, undo: () => get().update(id, { completed: false }) };
    }
    // One time of a repeating task: a completed copy stays in Completed, the task moves on to its next day.
    const copy: Task = { ...task, id: newTaskId(), repeat: null, completedAt: Date.now(), createdAt: Date.now() };
    edits++;
    set((s) => ({ tasks: [copy, ...s.tasks.map((x) => (x.id === id ? { ...x, due: next } : x))] }));
    send(id, () => api.patch(`/api/tasks/${id}`, { due: next, doneId: copy.id }), resync);
    const undo = () => {
      edits++;
      set((s) => ({ tasks: s.tasks.filter((x) => x.id !== copy.id).map((x) => (x.id === id ? { ...x, due: task.due } : x)) }));
      send(
        id,
        async () => {
          await api.del(`/api/tasks/${copy.id}`);
          await api.patch(`/api/tasks/${id}`, { due: task.due });
        },
        resync,
      );
    };
    return { next, undo };
  };

  const keepText = (id: string, edit: TextEdit | undefined) => {
    rememberText(useMail.getState().user?.id, id, edit);
    const textEdits = { ...get().textEdits };
    if (edit) textEdits[id] = edit;
    else delete textEdits[id];
    set({ textEdits });
  };

  // Only one text write per task can be in flight. Typing during it replaces
  // the waiting fields. A failed write is retried only on an explicit request.
  const saveText = (id: string, edit: TextEdit) => {
    const { changes, base } = edit;
    const expectedText = {
      ...(changes.title !== undefined && { title: base.title }),
      ...(changes.notes !== undefined && { notes: base.notes }),
    };
    send(id, async () => {
      try {
        const saved = await api.patch<Task>(`/api/tasks/${id}`, { ...changes, expectedText });
        const current = get().textEdits[id];
        if (!current) return;
        const remaining = { ...current.changes };
        if (remaining.title === changes.title) delete remaining.title;
        if (remaining.notes === changes.notes) delete remaining.notes;
        // The server normalizes editor HTML. Use its result for the next comparison.
        const normalized: TaskPatch = {};
        if (changes.notes !== undefined && remaining.notes === undefined && saved.notes !== changes.notes) normalized.notes = saved.notes;
        if (changes.title !== undefined && remaining.title === undefined && saved.title !== changes.title) normalized.title = saved.title;
        if (Object.keys(normalized).length) patchLocal(id, normalized);
        if (!Object.keys(remaining).length) return keepText(id, undefined);
        const next: TextEdit = {
          base: {
            title: changes.title !== undefined ? saved.title : base.title,
            notes: changes.notes !== undefined ? saved.notes : base.notes,
          },
          changes: remaining,
          status: "saving",
        };
        keepText(id, next);
        saveText(id, next);
      } catch (error) {
        const current = get().textEdits[id];
        const conflict = error instanceof ApiError && (error.status === 409 || error.status === 404);
        if (current) keepText(id, { ...current, status: conflict ? "conflict" : "failed" });
        if (conflict) resync();
      }
    }, resync);
  };

  const sendList = (id: string, request: () => Promise<unknown>) => send(`list:${id}`, request, resync);

  return {
    loadFailed: false,
    submissions: [],
    lastAdded: null,
    textEdits: {},
    retryText: (id) => {
      const current = get().textEdits[id];
      if (current?.status !== "failed") return;
      const edit = { ...current, status: "saving" as const };
      keepText(id, edit);
      saveText(id, edit);
    },
    discardText: (id) => {
      const edit = get().textEdits[id];
      if (!edit || edit.status === "saving") return;
      if (get().selectedId === id) get().select(null);
      keepText(id, undefined);
      patchLocal(id, {
        ...(edit.changes.title !== undefined && { title: edit.base.title }),
        ...(edit.changes.notes !== undefined && { notes: edit.base.notes }),
      });
      resync();
    },
    copyText: (id) => {
      const edit = get().textEdits[id];
      if (!edit || edit.status === "saving") return;
      const original = get().tasks.find((task) => task.id === id);
      // The copy stays in the same list and on the same day. Only the original repeats.
      const fields = original ? { listId: original.listId, priority: original.priority, due: original.due, time: original.time } : {};
      get().add({ ...fields, ...edit.base, ...edit.changes });
      get().discardText(id);
    },
    recover: (owner) => {
      const recoveredText = recoverText(owner);
      if (Object.keys(recoveredText).length) {
        const textEdits = { ...recoveredText, ...get().textEdits };
        set((s) => ({ textEdits, tasks: s.tasks.map((task) => textEdits[task.id] ? { ...task, ...textEdits[task.id].changes } : task) }));
      }
      const waiting = new Set(get().submissions.map((x) => x.task.id));
      const recovered = recoverTasks(owner).filter((task) => !waiting.has(task.id));
      const entries = reconcile(recovered.map((task) => ({ task, saving: false })), get().tasks);
      if (entries.length) set((s) => ({ submissions: [...s.submissions, ...entries] }));
    },
    retry: (id, correction) => {
      const entry = get().submissions.find((x) => x.task.id === id);
      const task = correction ?? entry?.task;
      if (!task || task.id !== id || entry?.saving) return;
      // Refresh can confirm the original while the correction sheet is open.
      const saved = get().tasks.find((x) => x.id === id);
      if (saved) {
        if (matchesSubmission(saved, task)) return get().discard(id);
        rememberTask(useMail.getState().user?.id, task);
        set((s) => ({ submissions: [{ task, saving: false, conflict: true }, ...s.submissions.filter((x) => x.task.id !== id)] }));
        return;
      }
      if (entry) void submit(task);
    },
    copySubmission: (id) => {
      const entry = get().submissions.find((x) => x.task.id === id);
      if (!entry?.conflict || entry.saving) return;
      const { title, notes, due, time, priority, listId, repeat } = entry.task;
      get().add({ title, notes, due, time, priority, listId, repeat });
      get().discard(id);
    },
    discard: (id) => {
      if (get().submissions.some((x) => x.task.id === id && x.saving)) return;
      forgetTask(id);
      set((s) => ({ submissions: s.submissions.filter((x) => x.task.id !== id) }));
    },
    ready: !LIVE,
    tasks: LIVE ? [] : buildMockTasks(),
    lists: LIVE ? [] : buildMockLists(),
    moreCompleted: false,
    loadingMore: false,
    view: "today",
    filter: [],
    selectedId: null,
    checked: [],
    checkAnchor: null,
    sorts: {},
    folded: {},
    addFocus: 0,

    init: async () => {
      if (typeof window !== "undefined" && !get().ready) {
        const saved = readJson<string | null>(VIEW_KEY, null);
        let filter = readJson<string[]>(FILTER_KEY, []);
        // Lists used to be views of their own ("list:<id>"): such a view is now the Inbox, filtered to that list.
        const old = saved?.startsWith("list:") ? saved.slice(5) : null;
        if (old) filter = [old];
        const view = old ? "inbox" : VIEWS.includes(saved as TaskView) ? (saved as TaskView) : null;
        // The filter's lists are checked once the lists are here (load).
        set({ sorts: readJson(SORT_KEY, {}), folded: readJson(FOLD_KEY, {}), filter: LIVE ? filter : knownFilter(filter, get().lists), ...(view ? { view } : {}) });
      }
      if (!LIVE || get().ready) return;
      try {
        await load();
      } catch {
        set({ loadFailed: true });
      }
    },
    refresh: async () => {
      if (!get().ready) return get().init();
      await load().catch(() => set({ loadFailed: true }));
    },
    loadMore: async () => {
      const done = get().tasks.filter((x) => x.completedAt !== null && x.deletedAt === null);
      if (!LIVE || !get().moreCompleted || get().loadingMore || !done.length) return;
      set({ loadingMore: true });
      try {
        const oldest = Math.min(...done.map((x) => x.completedAt!));
        const page = await api.get<TasksPage>(`/api/tasks?completedBefore=${oldest}`);
        const have = new Set(get().tasks.map((x) => x.id));
        set((s) => ({ tasks: [...s.tasks, ...page.tasks.filter((x) => !have.has(x.id))], moreCompleted: page.moreCompleted }));
      } catch {
        useMail.getState().pushToast({ icon: "error", message: t("Couldn't load tasks.") });
      } finally {
        set({ loadingMore: false });
      }
    },

    setView: (view) => {
      if (get().view === view) return;
      set({ view, selectedId: null, checked: [], checkAnchor: null });
      writeJson(VIEW_KEY, view);
    },
    toggleFilter: (id, only) => {
      const now = get().filter;
      const filter = only ? (now.length === 1 && now[0] === id ? [] : [id]) : now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
      set({ filter, selectedId: null, checked: [], checkAnchor: null });
      writeJson(FILTER_KEY, filter);
      track("taskFilter");
    },
    clearFilter: () => {
      if (!get().filter.length) return;
      set({ filter: [], selectedId: null, checked: [], checkAnchor: null });
      writeJson(FILTER_KEY, []);
    },
    select: (selectedId) => set({ selectedId }),
    toggleChecked: (id) => set((s) => ({ checked: s.checked.includes(id) ? s.checked.filter((x) => x !== id) : [...s.checked, id], checkAnchor: id })),
    setChecked: (checked) => set({ checked, checkAnchor: checked.at(-1) ?? null }),
    check: (id, mode, order) =>
      set((s) => {
        // The task open in the details counts as picked: the first ⌘-click adds to it, as in Finder.
        const open = s.selectedId && order.includes(s.selectedId) ? s.selectedId : null;
        if (mode === "range") {
          const anchor = s.checkAnchor ?? open ?? id;
          const a = order.indexOf(anchor);
          const b = order.indexOf(id);
          if (a < 0 || b < 0) return { checked: [id], checkAnchor: id, selectedId: null };
          return { checked: order.slice(Math.min(a, b), Math.max(a, b) + 1), checkAnchor: anchor, selectedId: null };
        }
        const base = s.checked.length ? s.checked : open && open !== id ? [open] : [];
        return { checked: base.includes(id) ? base.filter((x) => x !== id) : [...base, id], checkAnchor: id, selectedId: null };
      }),
    updateMany: (ids, changes) => {
      // Clearing a day clears both dependent fields on the server. Undo must restore all three.
      const patch = changes.due === null ? { ...changes, time: null, repeat: null } : changes;
      const keys = Object.keys(patch) as (keyof BulkPatch)[];
      const picked = new Set(ids);
      const was = get()
        .tasks.filter((x) => picked.has(x.id) && keys.some((k) => x[k] !== patch[k]))
        .map((x) => ({ id: x.id, patch: Object.fromEntries(keys.map((k) => [k, x[k]])) as BulkPatch }));
      if (!was.length) return;
      for (const { id } of was) get().update(id, patch);
      const n = was.length;
      const list = patch.listId ? get().lists.find((l) => l.id === patch.listId) : null;
      const note =
        patch.listId === undefined
          ? tn(n, "Changed {n} task", "Changed {n} tasks")
          : list
            ? tn(n, "Moved {n} task to {list}", "Moved {n} tasks to {list}", { list: list.name })
            : tn(n, "Took {n} task out of its category", "Took {n} tasks out of their category");
      const message = n === 1 && patch.due !== undefined
        ? t("Task date · {date}", { date: dueLabel({ due: patch.due, time: patch.time ?? null }, new Date()) || t("No date") })
        : note;
      toast(message, () => {
        // A second edit can arrive while the first Undo button is still on screen.
        const current = new Map(get().tasks.map((task) => [task.id, task]));
        for (const w of was) {
          const task = current.get(w.id);
          if (task && keys.every((k) => task[k] === patch[k])) get().update(w.id, w.patch);
        }
      });
    },
    completeMany: (ids, done) => {
      const picked = new Set(ids);
      const tasks = get().tasks.filter((x) => picked.has(x.id) && (x.completedAt === null) === done);
      if (!tasks.length) return;
      if (!done) {
        for (const task of tasks) get().update(task.id, { completed: false });
        return;
      }
      const changes = tasks.map(finishTask);
      track("taskDone");
      const next = changes.length === 1 && changes[0].next;
      const message = next
        ? t("Done. Next time: {when}", { when: dueLabel({ due: next, time: tasks[0].time }, new Date()) })
        : tasks.length === 1 ? t("Task completed") : tn(tasks.length, "{n} task completed", "{n} tasks completed");
      toast(message, () => changes.forEach((change) => change.undo()));
    },
    removeMany: (ids) => {
      const gone = ids.filter((id) => get().tasks.some((x) => x.id === id && x.deletedAt === null));
      if (!gone.length) return;
      for (const id of gone) get().update(id, { deleted: true });
      if (get().selectedId && gone.includes(get().selectedId!)) set({ selectedId: null });
      toast(gone.length === 1 ? t("Moved to Trash") : tn(gone.length, "{n} task moved to Trash", "{n} tasks moved to Trash"), () => gone.forEach((id) => get().restore(id)));
    },

    add: (input, onResult) => {
      const task: Task = {
        id: newTaskId(),
        notes: "",
        priority: 0,
        due: null,
        time: null,
        completedAt: null,
        deletedAt: null,
        order: topOrder([...get().tasks, ...get().submissions.map((x) => x.task)]),
        createdAt: Date.now(),
        listId: null,
        repeat: null,
        ...input,
      };
      track("taskNew");
      void submit(task, !onResult).then(onResult);
      return task;
    },

    update: (id, patch) => {
      const task = get().tasks.find((x) => x.id === id);
      if (!task) return;
      patchLocal(id, patch);
      if (LIVE && (patch.title !== undefined || patch.notes !== undefined)) {
        const { title, notes, ...rest } = patch;
        const current = get().textEdits[id];
        const changes = { ...current?.changes };
        if (title !== undefined) changes.title = title;
        if (notes !== undefined) changes.notes = notes;
        const edit: TextEdit = { base: current?.base ?? { title: task.title, notes: task.notes }, changes, status: current?.status ?? "saving" };
        keepText(id, edit);
        if (!current) saveText(id, edit);
        if (!Object.keys(rest).length) return;
        patch = rest;
      }
      if (patch.due !== undefined || patch.time !== undefined) track("taskDate");
      if (patch.priority !== undefined) track("taskPriority");
      if (patch.repeat) track("taskRepeat");
      send(id, () => api.patch(`/api/tasks/${id}`, patch), resync);
    },

    complete: (id, done) => get().completeMany([id], done),
    remove: (id) => {
      get().update(id, { deleted: true });
      if (get().selectedId === id) set({ selectedId: null });
      toast(t("Moved to Trash"), () => get().restore(id));
    },
    restore: (id) => get().update(id, { deleted: false }),
    emptyTrash: (ids) => {
      if (!get().filter.length) get().deleteTrashed(ids);
    },
    deleteTrashed: (ids) => {
      const confirmed = new Set(ids);
      const gone = get().tasks.filter((x) => x.deletedAt !== null && confirmed.has(x.id)).map((x) => x.id);
      if (!gone.length) return;
      const waiting = gone.map((id) => queues.get(id));
      edits++;
      set((s) => ({ tasks: s.tasks.filter((x) => x.deletedAt === null || !confirmed.has(x.id)), selectedId: null, checked: [] }));
      send("trash", async () => {
        await Promise.all(waiting);
        await api.del("/api/tasks/trash", { ids: gone });
        for (const id of gone) if (get().textEdits[id]) keepText(id, undefined);
      }, resync);
    },

    place: (id, section, beforeId) => {
      const task = get().tasks.find((x) => x.id === id);
      if (!task) return;
      const patch: TaskPatch = {};
      if (section.drop?.due !== undefined && section.drop.due !== task.due) patch.due = section.drop.due;
      if (section.drop?.priority !== undefined && section.drop.priority !== task.priority) patch.priority = section.drop.priority;
      if (section.done && task.completedAt === null) {
        track("taskDrag");
        return get().complete(id, true);
      }
      if (!section.done && task.completedAt !== null) patch.completed = false;
      // Its place among the others, as far as the sort leaves that to the hand.
      const { sorts, view } = get();
      const orders = canReorder(sorts, view, section) ? (dropPlace(section.tasks, droppedInto(section, task), sortOf(sorts, view), beforeId)?.orders ?? {}) : {};
      if (orders[id] !== undefined) patch.order = orders[id];
      const others = Object.entries(orders).filter(([other]) => other !== id);
      if (!Object.keys(patch).length && !others.length) return;
      track("taskDrag");
      for (const [other, order] of others) get().update(other, { order });
      if (Object.keys(patch).length) get().update(id, patch);
    },

    setSort: (view, sort) => {
      const sorts = { ...get().sorts, [view]: sort };
      set({ sorts });
      writeJson(SORT_KEY, sorts);
    },
    setFolded: (key, value) => {
      const folded = { ...get().folded, [key]: value };
      set({ folded });
      writeJson(FOLD_KEY, folded);
    },
    focusAdd: () => set((s) => ({ addFocus: s.addFocus + 1 })),

    addList: (full) => {
      const { emoji, name } = splitEmoji(full);
      const list: TaskList = { id: newListId(), kind: "list", name, emoji, image: null, folderId: null, order: (categoriesOf(get().lists).at(-1)?.order ?? 0) + 1024 };
      edits++;
      set((s) => ({ lists: [...s.lists, list] }));
      track("taskList");
      sendList(list.id, () => api.post("/api/tasks/lists", list));
      return list;
    },
    renameList: (id, full) => {
      const { emoji, name } = splitEmoji(full);
      if (!name) return;
      edits++;
      set((s) => ({ lists: s.lists.map((l) => (l.id === id ? { ...l, name, emoji } : l)) }));
      sendList(id, () => api.patch(`/api/tasks/lists/${id}`, { name, emoji }));
    },
    setListIcon: (id, { emoji, image }) => {
      edits++;
      set((s) => ({ lists: s.lists.map((l) => (l.id === id ? { ...l, emoji, image } : l)) }));
      track("taskListIcon");
      sendList(id, () => api.patch(`/api/tasks/lists/${id}`, { emoji, image }));
    },
    stepList: (id, delta) => {
      const list = get().lists.find((l) => l.id === id);
      if (!list) return;
      const siblings = categoriesOf(get().lists);
      const at = siblings.findIndex((l) => l.id === id);
      const other = siblings[at + delta];
      if (!other) return;
      // The two swap places.
      edits++;
      set((s) => ({ lists: s.lists.map((l) => (l.id === id ? { ...l, order: other.order } : l.id === other.id ? { ...l, order: list.order } : l)) }));
      sendList(id, () => api.patch(`/api/tasks/lists/${id}`, { order: other.order }));
      sendList(other.id, () => api.patch(`/api/tasks/lists/${other.id}`, { order: list.order }));
    },
    deleteList: (id) => {
      const list = get().lists.find((l) => l.id === id);
      if (!list) return;
      edits++;
      const now = Date.now();
      set((s) => ({
        lists: s.lists.filter((l) => l.id !== id),
        tasks: s.tasks.map((x) => (x.listId !== id ? x : x.completedAt === null ? { ...x, listId: null, deletedAt: x.deletedAt ?? now } : { ...x, listId: null })),
        filter: s.filter.filter((x) => x !== id),
      }));
      writeJson(FILTER_KEY, get().filter);
      sendList(id, () => api.del(`/api/tasks/lists/${id}`));
    },
    importTickTick: async (csv) => {
      if (!LIVE) return t("The prototype can't import. Sign in to Kolbaba first.");
      try {
        const result = await api.post<{ tasks: number; lists: number; skipped: number }>("/api/tasks/import", { csv, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
        track("taskImport");
        edits++;
        await load();
        return result;
      } catch (err) {
        return (err as Error).message || t("That didn't work. Try again.");
      }
    },
  };
});
