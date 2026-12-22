import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { newListId, newTaskId } from "@/lib/tasks/types";
import { db, schema } from "./db";
import { createTask, createTaskList, deleteTask, deleteTaskList, emptyTrash, ListBody, ListPatchBody, listTasks, TaskBody, TaskPatchBody, updateTask, updateTaskList } from "./tasks";

const DOMAIN = "tasks-test.invalid";
let me = "";
let other = "";

beforeEach(async () => {
  await db().delete(schema.users).where(like(schema.users.email, `%@${DOMAIN}`));
  const rows = await db()
    .insert(schema.users)
    .values([{ email: `me@${DOMAIN}` }, { email: `other@${DOMAIN}` }])
    .returning();
  [me, other] = rows.map((r) => r.id);
});

afterAll(async () => {
  await db().delete(schema.users).where(like(schema.users.email, `%@${DOMAIN}`));
});

const input = (over: Partial<Parameters<typeof createTask>[1]> = {}) => TaskBody.parse({ id: newTaskId(), title: "Water the plants", notes: "", priority: 0, due: null, time: null, order: 0, ...over });

describe("tasks", () => {
  it("are kept with their day, time, priority and description, cleaned of anything unsafe", async () => {
    const task = await createTask(me, input({ title: "  Send   the invoice ", notes: '<p>Hours <img src=x onerror="alert(1)"><script>x()</script></p>', priority: 3, due: "2026-11-20", time: "09:30" }));
    expect(task).toMatchObject({ title: "Send the invoice", priority: 3, due: "2026-11-20", time: "09:30", completedAt: null, deletedAt: null });
    expect(task.notes).not.toMatch(/script|onerror/);
    expect((await listTasks(me)).tasks.map((x) => x.id)).toEqual([task.id]);
    // Someone else's list doesn't have it, and can't change it.
    expect((await listTasks(other)).tasks).toEqual([]);
    await expect(updateTask(other, task.id, { title: "Mine now" })).rejects.toMatchObject({ status: 404 });
  });

  it("retries text edits without overwriting newer words from another device", async () => {
    const task = await createTask(me, input({ title: "Plan", notes: "<p>Today</p>" }));
    const retry = TaskPatchBody.parse({ title: "Outline", expectedText: { title: "Plan" } });
    await updateTask(me, task.id, retry);
    expect((await updateTask(me, task.id, retry)).title).toBe("Outline");
    await updateTask(me, task.id, { notes: "<p>Tomorrow</p>" });
    await expect(updateTask(me, task.id, {
      title: "Lost", notes: "<p>Later</p>", expectedText: { title: "Outline", notes: "<p>Today</p>" },
    })).rejects.toMatchObject({ status: 409 });
    const [saved] = (await listTasks(me)).tasks;
    expect(saved).toMatchObject({ title: "Outline", notes: "<p>Tomorrow</p>" });
    // Changing only the title still works, independent of the other person's edit.
    await updateTask(me, task.id, { title: "Agenda", expectedText: { title: "Outline" } });
    expect((await listTasks(me)).tasks[0]).toMatchObject({ title: "Agenda", notes: "<p>Tomorrow</p>" });
  });

  it("are created once when the same one is sent twice", async () => {
    const body = input();
    const first = await createTask(me, body);
    const again = await createTask(me, { ...body, title: "Changed meanwhile" });
    expect(again.title).toBe(first.title);
    // An id another user has isn't theirs to take.
    await expect(createTask(other, body)).rejects.toMatchObject({ status: 409 });
  });

  it("tick off and back, go to Trash and back, keeping when it first happened", async () => {
    const task = await createTask(me, input({ due: "2026-11-20", time: "10:00" }));
    const done = await updateTask(me, task.id, { completed: true });
    expect(done.completedAt).not.toBeNull();
    expect((await updateTask(me, task.id, { completed: true })).completedAt).toBe(done.completedAt);
    expect((await updateTask(me, task.id, { completed: false })).completedAt).toBeNull();
    // No day, no time.
    expect(await updateTask(me, task.id, { due: null })).toMatchObject({ due: null, time: null });
    const trashed = await updateTask(me, task.id, { deleted: true });
    expect(trashed.deletedAt).not.toBeNull();
    expect((await updateTask(me, task.id, { deleted: false })).deletedAt).toBeNull();
  });

  it("checks what's sent", () => {
    expect(TaskPatchBody.safeParse({ due: null, time: "10:00" }).success).toBe(false);
    expect(TaskPatchBody.safeParse({ time: "24:00" }).success).toBe(false);
    expect(TaskPatchBody.safeParse({ priority: 4 }).success).toBe(false);
    expect(TaskBody.safeParse({ ...input(), id: "not-a-task-id" }).success).toBe(false);
  });

  it("list every open task and Trash, and the completed ones a page at a time", async () => {
    const open = await createTask(me, input({ title: "Open" }));
    const done = [];
    for (let i = 0; i < 202; i++) done.push(await createTask(me, input({ title: `Done ${i}` })));
    // Completed a minute apart, oldest first.
    for (const [i, task] of done.entries()) {
      await db().update(schema.tasks).set({ completedAt: new Date(Date.now() - (300 - i) * 60_000) }).where(eq(schema.tasks.id, task.id));
    }
    const first = await listTasks(me);
    expect(first.moreCompleted).toBe(true);
    expect(first.tasks.filter((x) => x.completedAt === null).map((x) => x.id)).toEqual([open.id]);
    const shown = first.tasks.filter((x) => x.completedAt !== null);
    expect(shown).toHaveLength(200);
    expect(shown[0].title).toBe("Done 201");
    const older = await listTasks(me, Math.min(...shown.map((x) => x.completedAt!)));
    expect(older.moreCompleted).toBe(false);
    expect(older.tasks.map((x) => x.title)).toEqual(["Done 1", "Done 0"]);
  });

  it("are gone for good from Trash: one, all of it, or by themselves after 30 days", async () => {
    const a = await createTask(me, input({ title: "A" }));
    const b = await createTask(me, input({ title: "B" }));
    const c = await createTask(me, input({ title: "C" }));
    const old = await createTask(me, input({ title: "Old" }));
    for (const task of [a, b, c]) await updateTask(me, task.id, { deleted: true });
    await db().update(schema.tasks).set({ deletedAt: new Date(Date.now() - 31 * 86_400_000) }).where(eq(schema.tasks.id, old.id));
    await deleteTask(me, a.id);
    expect((await listTasks(me)).tasks.map((x) => x.title).sort()).toEqual(["B", "C"]);
    await emptyTrash(me, [b.id]);
    expect((await listTasks(me)).tasks.map((x) => x.title)).toEqual(["C"]);
    const theirs = await createTask(other, input({ title: "Other" }));
    await updateTask(other, theirs.id, { deleted: true });
    await updateTask(me, c.id, { deleted: false });
    await emptyTrash(me, [c.id, theirs.id]);
    expect((await listTasks(me)).tasks[0].id).toBe(c.id);
    expect((await listTasks(other)).tasks[0].id).toBe(theirs.id);
    await updateTask(me, c.id, { deleted: true });
    await emptyTrash(me, [c.id]);
    expect((await listTasks(me)).tasks).toEqual([]);
  });

  it("one time of a repeating task done: a completed copy stays, the task moves on", async () => {
    const task = await createTask(me, input({ title: "Water the plants", due: "2026-11-13", repeat: "FREQ=DAILY" }));
    expect(task.repeat).toBe("FREQ=DAILY;INTERVAL=1");
    const doneId = newTaskId();
    const moved = await updateTask(me, task.id, { due: "2026-11-14", doneId });
    expect(moved).toMatchObject({ due: "2026-11-14", completedAt: null, repeat: "FREQ=DAILY;INTERVAL=1" });
    const copy = (await listTasks(me)).tasks.find((x) => x.id === doneId);
    expect(copy).toMatchObject({ title: "Water the plants", due: "2026-11-13", repeat: null });
    expect(copy?.completedAt).not.toBeNull();
    // A day taken away takes the repeating with it.
    expect(await updateTask(me, task.id, { due: null })).toMatchObject({ due: null, repeat: null });
  });
});

describe("lists", () => {
  const list = (over: Partial<Parameters<typeof createTaskList>[1]> = {}) => ListBody.parse({ id: newListId(), kind: "list", name: "Errands", emoji: null, order: 0, ...over });

  it("hold tasks, are one level (no folders), and are the user's own", async () => {
    const garden = await createTaskList(me, list({ name: "Garden", emoji: "🌱" }));
    expect(garden).toMatchObject({ kind: "list", folderId: null });
    const task = await createTask(me, input({ listId: garden.id }));
    expect(task.listId).toBe(garden.id);
    expect((await listTasks(me)).lists.map((l) => l.name)).toEqual(["Garden"]);
    // Folders aren't made any more, and nobody else's list takes any task.
    expect(ListBody.safeParse({ id: newListId(), kind: "folder", name: "Someday", emoji: null, order: 0 }).success).toBe(false);
    await expect(createTask(other, input({ listId: garden.id }))).rejects.toMatchObject({ status: 404 });
    await expect(updateTaskList(other, garden.id, { name: "Mine" })).rejects.toMatchObject({ status: 404 });
  });

  it("take a small picture of the user's own as their icon, and only that", async () => {
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const made = await createTaskList(me, list({ name: "Logo" }));
    expect(made.image).toBeNull();
    const pictured = await updateTaskList(me, made.id, ListPatchBody.parse({ image: png, emoji: null }));
    expect(pictured.image).toBe(png);
    expect((await listTasks(me)).lists.find((l) => l.id === made.id)?.image).toBe(png);
    for (const bad of ["data:image/svg+xml;base64,PHN2Zz4=", "https://evil.example/x.png", `data:image/png;base64,${"A".repeat(80_000)}`]) {
      expect(ListPatchBody.safeParse({ image: bad }).success).toBe(false);
    }
    expect((await updateTaskList(me, made.id, ListPatchBody.parse({ image: null }))).image).toBeNull();
  });

  it("deleted, send their open tasks to Trash", async () => {
    const garden = await createTaskList(me, list({ name: "Garden" }));
    const open = await createTask(me, input({ title: "Open", listId: garden.id }));
    const done = await createTask(me, input({ title: "Done", listId: garden.id }));
    await updateTask(me, done.id, { completed: true });
    await deleteTaskList(me, garden.id);
    const { tasks, lists } = await listTasks(me);
    expect(lists).toEqual([]);
    expect(tasks.find((x) => x.id === open.id)).toMatchObject({ listId: null, deletedAt: expect.any(Number) });
    expect(tasks.find((x) => x.id === done.id)).toMatchObject({ listId: null, deletedAt: null });
  });
});
