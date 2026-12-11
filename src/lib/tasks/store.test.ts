import { beforeEach, describe, expect, it } from "vitest";
import { useMail } from "../store";
import { pickedWith, useTasks } from "./store";
import type { Task } from "./types";

let n = 0;
const task = (over: Partial<Task> = {}): Task => ({
  id: `tsk_pick${String(++n).padStart(16, "0")}`,
  title: `Task ${n}`,
  notes: "",
  priority: 0,
  due: null,
  time: null,
  completedAt: null,
  deletedAt: null,
  order: n,
  createdAt: 0,
  listId: null,
  repeat: null,
  ...over,
});

const [a, b, c, d, e] = [task(), task(), task(), task({ priority: 2, listId: "lst_home" }), task()];
const order = [a, b, c, d, e].map((x) => x.id);

beforeEach(() => {
  useTasks.setState({
    tasks: [a, b, c, d, e],
    lists: [
      { id: "lst_home", kind: "list", name: "Home", emoji: null, image: null, folderId: null, order: 1 },
      { id: "lst_work", kind: "list", name: "Work", emoji: null, image: null, folderId: null, order: 2 },
    ],
    checked: [],
    checkAnchor: null,
    selectedId: null,
  });
  useMail.setState({ toasts: [] });
});

describe("picking several tasks with the mouse", () => {
  it("picks a range from the last picked task, either way", () => {
    const { check } = useTasks.getState();
    check(b.id, "toggle", order);
    check(d.id, "range", order);
    expect(useTasks.getState().checked).toEqual([b.id, c.id, d.id]);
    // Another Shift-click keeps the same start, as in the mail and in Finder.
    check(a.id, "range", order);
    expect(useTasks.getState().checked).toEqual([a.id, b.id]);
  });

  it("starts a range at the open task, and closes it", () => {
    useTasks.setState({ selectedId: c.id });
    useTasks.getState().check(e.id, "range", order);
    expect(useTasks.getState().checked).toEqual([c.id, d.id, e.id]);
    expect(useTasks.getState().selectedId).toBeNull();
  });

  it("adds the open task on the first ⌘-click, then picks and drops one at a time", () => {
    useTasks.setState({ selectedId: a.id });
    const { check } = useTasks.getState();
    check(c.id, "toggle", order);
    expect(useTasks.getState().checked).toEqual([a.id, c.id]);
    check(e.id, "toggle", order);
    check(a.id, "toggle", order);
    expect(useTasks.getState().checked).toEqual([c.id, e.id]);
  });

  it("acts on all the picked tasks only from one of them", () => {
    useTasks.setState({ checked: [b.id, c.id] });
    expect(pickedWith(b.id)).toEqual([b.id, c.id]);
    expect(pickedWith(a.id)).toEqual([a.id]);
    // One picked task alone is just that task.
    useTasks.setState({ checked: [b.id] });
    expect(pickedWith(b.id)).toEqual([b.id]);
  });
});

describe("changing several tasks at once", () => {
  const byId = (id: string) => useTasks.getState().tasks.find((x) => x.id === id)!;

  it("moves them to a category, says so, and undoes it task by task", () => {
    useTasks.getState().updateMany([c.id, d.id], { listId: "lst_work" });
    expect(byId(c.id).listId).toBe("lst_work");
    expect(byId(d.id).listId).toBe("lst_work");
    const note = useMail.getState().toasts.at(-1)!;
    expect(note.message).toBe("Moved 2 tasks to Work");
    note.undo!();
    expect(byId(c.id).listId).toBeNull();
    expect(byId(d.id).listId).toBe("lst_home");
  });

  it("gives back each task's own priority on undo", () => {
    useTasks.getState().updateMany([a.id, d.id], { priority: 3 });
    expect([byId(a.id).priority, byId(d.id).priority]).toEqual([3, 3]);
    useMail.getState().toasts.at(-1)!.undo!();
    expect([byId(a.id).priority, byId(d.id).priority]).toEqual([0, 2]);
  });
});
