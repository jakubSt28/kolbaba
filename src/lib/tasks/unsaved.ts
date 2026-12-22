import { dayKey, parseDay } from "../calendar/dates";
import { parseRule } from "./repeat";
import { LIST_ID, PRIORITIES, TASK_ID, type Task } from "./types";
import type { QuickDraft } from "./store";

// Unsubmitted text belongs to this tab. A task started from mail belongs to its conversation.
const draftPrefix = "kolbaba:task-draft:";
const draftKey = (threadId?: string) => draftPrefix + (threadId ? "mail:" + threadId : "quick");

export function rememberDraft(owner: string | undefined, draft: QuickDraft | null, threadId?: string) {
  if (!owner) return;
  try {
    if (draft && (draft.text || draft.description || draft.date || draft.priority || draft.listId !== undefined)) {
      sessionStorage.setItem(draftKey(threadId), JSON.stringify({ owner, draft }));
    } else sessionStorage.removeItem(draftKey(threadId));
  } catch {
    // Typing must still work when storage is disabled or full.
  }
}

export function recoverDraft(owner: string | undefined, threadId?: string): QuickDraft | null {
  if (!owner) return null;
  try {
    const record = JSON.parse(sessionStorage.getItem(draftKey(threadId)) ?? "null");
    if (record?.owner !== owner) return null;
    const { text, description, literalEnding, date, priority, listId } = record.draft;
    if (typeof text !== "string" || (priority !== undefined && !PRIORITIES.includes(priority))) return null;
    if (listId != null && (typeof listId !== "string" || !LIST_ID.test(listId))) return null;
    const result: QuickDraft = { text, priority, listId };
    if (typeof literalEnding === "string") result.literalEnding = literalEnding;
    if (typeof description === "string") result.description = description;
    if (date !== undefined) {
      const { due, time, repeat } = date;
      if (due !== null && (typeof due !== "string" || dayKey(parseDay(due)) !== due)) return null;
      if (time !== null && (!due || typeof time !== "string" || !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(time))) return null;
      if (repeat !== null && (!due || typeof repeat !== "string" || !parseRule(repeat))) return null;
      result.date = { due, time, repeat };
    }
    return result;
  } catch {
    return null;
  }
}

// One record per submission so that two open windows never overwrite each other's work.
// Only a signed-in user can recover their own tasks. A retry reuses the original task ID.
const prefix = "kolbaba:unsaved-task:";

export function rememberTask(owner: string | undefined, task: Task) {
  if (!owner) return;
  try {
    localStorage.setItem(prefix + task.id, JSON.stringify({ owner, task }));
  } catch {
    // When storage is unavailable the in-memory copy still supports Retry.
  }
}

export function forgetTask(id: string) {
  try {
    localStorage.removeItem(prefix + id);
  } catch {}
}

export function clearUnsavedTasks() {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(editPrefix) || key.startsWith(draftPrefix)) sessionStorage.removeItem(key);
  } catch {}
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key);
  } catch {}
}

export function recoverTasks(owner: string): Task[] {
  const tasks: Task[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        const record = JSON.parse(localStorage.getItem(key) ?? "null");
        const task = record?.task;
        if (record?.owner === owner && TASK_ID.test(task?.id) && key === prefix + task.id && typeof task.title === "string") tasks.push(task);
      } catch {}
    }
  } catch {}
  return tasks;
}

// Keep unacknowledged edits in this tab, including across reloads. Another tab may
// be changing the same task and must not clear our copy when its request succeeds.
type TextFields = Pick<Task, "title" | "notes">;
export interface TextEdit {
  base: TextFields;
  changes: Partial<TextFields>;
  status: "saving" | "failed" | "conflict";
}

const editPrefix = "kolbaba:task-text:";

export function rememberText(owner: string | undefined, id: string, edit: TextEdit | undefined) {
  if (!owner) return;
  try {
    if (edit) sessionStorage.setItem(editPrefix + id, JSON.stringify({ owner, edit }));
    else sessionStorage.removeItem(editPrefix + id);
  } catch {
    // The in-memory copy stays available even if the browser blocks storage.
  }
}

export function recoverText(owner: string): Record<string, TextEdit> {
  const recovered: Record<string, TextEdit> = {};
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (!key.startsWith(editPrefix)) continue;
      const id = key.slice(editPrefix.length);
      if (!TASK_ID.test(id)) continue;
      try {
        const record = JSON.parse(sessionStorage.getItem(key) ?? "null");
        if (record?.owner !== owner) continue;
        const { base, changes, status } = record.edit;
        if (typeof base.title !== "string" || typeof base.notes !== "string") continue;
        const text: Partial<TextFields> = {};
        if (typeof changes.title === "string") text.title = changes.title;
        if (typeof changes.notes === "string") text.notes = changes.notes;
        if (Object.keys(text).length) recovered[id] = { base: { title: base.title, notes: base.notes }, changes: text, status: status === "conflict" ? status : "failed" };
      } catch {}
    }
  } catch {}
  return recovered;
}
