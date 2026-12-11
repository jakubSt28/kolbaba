"use client";

import { create } from "zustand";
import { t, tn } from "../i18n";
import { api, LIVE } from "../live";
import { useMail } from "../store";
import { track } from "../usage";
import { dayFrom, dropPlace, droppedInto, dueLabel, sortKeepsHand, splitEmoji, topOrder, type TaskSection } from "./logic";
import { buildMockLists, buildMockTasks } from "./mock";
import { nextDue } from "./repeat";
import { newListId, newTaskId, type Task, type TaskList, type TaskPatch, type TaskSort, type TaskView, type TasksPage } from "./types";

/**
 * The tasks' own store, beside the mail's and the calendar's. Every change shows at once and goes
 * to the server behind it; the changes of one task go one after another, so a task can be written
 * in while the server is still saving it.
 */

interface TasksState {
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
  add: (input: Partial<Omit<Task, "id">> & { title: string }) => Task;
  update: (id: string, patch: TaskPatch) => void;
  complete: (id: string, done: boolean) => void;
  remove: (id: string) => void;
  restore: (id: string) => void;
  destroy: (id: string) => void;
  emptyTrash: () => void;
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
      toast((err as Error).message || t("That didn't work. Try again."));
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
  // Something didn't save: what the server has is what's true.
  const resync = () => {
    edits++;
    void load(true);
  };
  const load = async (force = false) => {
    if (!LIVE) return;
    const started = edits;
    const page = await api.get<TasksPage>("/api/tasks");
    // A change made meanwhile isn't in this answer yet: the next one will have it.
    if (!force && (edits !== started || pending > 0)) return;
    set({ tasks: page.tasks, lists: page.lists, moreCompleted: page.moreCompleted, ready: true });
    const filter = knownFilter(get().filter, page.lists);
    if (filter.length !== get().filter.length) {
      set({ filter });
      writeJson(FILTER_KEY, filter);
    }
  };
  const sendList = (id: string, request: () => Promise<unknown>) => send(`list:${id}`, request, resync);

  return {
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
        await load(true);
      } catch (err) {
        toast((err as Error).message);
      }
    },
    refresh: async () => {
      if (!get().ready) return;
      await load().catch(() => {});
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
      } catch (err) {
        toast((err as Error).message);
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
    updateMany: (ids, patch) => {
      const keys = Object.keys(patch) as (keyof BulkPatch)[];
      const was = get()
        .tasks.filter((x) => ids.includes(x.id))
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
      toast(note, () => was.forEach((w) => get().update(w.id, w.patch)));
    },
    completeMany: (ids, done) => {
      const tasks = get().tasks.filter((x) => ids.includes(x.id) && (x.completedAt === null) === done);
      // A repeating task moves on to its next day, and says when that is.
      const repeating = done ? tasks.filter((x) => x.repeat && x.due) : [];
      for (const x of repeating) get().complete(x.id, true);
      const plain = tasks.filter((x) => !repeating.includes(x)).map((x) => x.id);
      if (!plain.length) return;
      for (const id of plain) get().update(id, { completed: done });
      if (!done) return;
      track("taskDone");
      const undo = () => plain.forEach((id) => get().update(id, { completed: false }));
      toast(plain.length === 1 ? t("Task completed") : tn(plain.length, "{n} task completed", "{n} tasks completed"), undo);
    },
    removeMany: (ids) => {
      const gone = ids.filter((id) => get().tasks.some((x) => x.id === id && x.deletedAt === null));
      if (!gone.length) return;
      for (const id of gone) get().update(id, { deleted: true });
      if (get().selectedId && gone.includes(get().selectedId!)) set({ selectedId: null });
      toast(gone.length === 1 ? t("Moved to Trash") : tn(gone.length, "{n} task moved to Trash", "{n} tasks moved to Trash"), () => gone.forEach((id) => get().restore(id)));
    },

    add: (input) => {
      const task: Task = {
        id: newTaskId(),
        notes: "",
        priority: 0,
        due: null,
        time: null,
        completedAt: null,
        deletedAt: null,
        order: topOrder(get().tasks),
        createdAt: Date.now(),
        listId: null,
        repeat: null,
        ...input,
      };
      edits++;
      set((s) => ({ tasks: [task, ...s.tasks] }));
      track("taskNew");
      send(
        task.id,
        () =>
          api.post("/api/tasks", { id: task.id, title: task.title, notes: task.notes, priority: task.priority, due: task.due, time: task.time, order: task.order, listId: task.listId, repeat: task.repeat }),
        () => set((s) => ({ tasks: s.tasks.filter((x) => x.id !== task.id) })),
      );
      return task;
    },

    update: (id, patch) => {
      if (!get().tasks.some((x) => x.id === id)) return;
      patchLocal(id, patch);
      if (patch.due !== undefined || patch.time !== undefined) track("taskDate");
      if (patch.priority !== undefined) track("taskPriority");
      if (patch.repeat) track("taskRepeat");
      send(id, () => api.patch(`/api/tasks/${id}`, patch), resync);
    },

    complete: (id, done) => {
      const task = get().tasks.find((x) => x.id === id);
      if (!task) return;
      const next = done && task.repeat && task.due && task.completedAt === null ? nextDue(task.due, task.repeat, dayFrom(new Date(), 0)) : null;
      if (!next) {
        get().update(id, { completed: done });
        if (!done) return;
        track("taskDone");
        return toast(t("Task completed"), () => get().update(id, { completed: false }));
      }
      // One time of a repeating task: a completed copy stays in Completed, the task moves on to its next day.
      const copy: Task = { ...task, id: newTaskId(), repeat: null, completedAt: Date.now(), createdAt: Date.now() };
      edits++;
      set((s) => ({ tasks: [copy, ...s.tasks.map((x) => (x.id === id ? { ...x, due: next } : x))] }));
      track("taskDone");
      send(id, () => api.patch(`/api/tasks/${id}`, { due: next, doneId: copy.id }), resync);
      toast(t("Done. Next time: {when}", { when: dueLabel({ due: next, time: task.time }, new Date()) }), () => {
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
      });
    },
    remove: (id) => {
      get().update(id, { deleted: true });
      if (get().selectedId === id) set({ selectedId: null });
      toast(t("Moved to Trash"), () => get().restore(id));
    },
    restore: (id) => get().update(id, { deleted: false }),
    destroy: (id) => {
      edits++;
      set((s) => ({ tasks: s.tasks.filter((x) => x.id !== id), selectedId: s.selectedId === id ? null : s.selectedId }));
      send(id, () => api.del(`/api/tasks/${id}`), resync);
    },
    emptyTrash: () => {
      edits++;
      set((s) => ({ tasks: s.tasks.filter((x) => x.deletedAt === null), selectedId: null }));
      send("trash", () => api.del("/api/tasks/trash"), resync);
    },

    place: (id, section, beforeId) => {
      const task = get().tasks.find((x) => x.id === id);
      if (!task) return;
      const patch: TaskPatch = {};
      if (section.drop?.due !== undefined && section.drop.due !== task.due) patch.due = section.drop.due;
      if (section.drop?.priority !== undefined && section.drop.priority !== task.priority) patch.priority = section.drop.priority;
      if (!!section.done !== (task.completedAt !== null)) patch.completed = !!section.done;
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
        await load(true);
        return result;
      } catch (err) {
        return (err as Error).message || t("That didn't work. Try again.");
      }
    },
  };
});
