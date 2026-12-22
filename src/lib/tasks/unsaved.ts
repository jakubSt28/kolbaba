import { TASK_ID, type Task } from "./types";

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
