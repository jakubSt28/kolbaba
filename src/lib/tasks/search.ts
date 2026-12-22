import { htmlToText } from "../utils";
import type { Task } from "./types";

const fold = (text: string) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const index = new WeakMap<Task, { title: string; text: string }>();

/** Search across views and categories. Trash stays separate from ordinary results. */
export function taskMatches(tasks: Task[], query: string, trash: boolean) {
  const phrase = fold(query.trim());
  if (!phrase) return [];
  const words = phrase.split(/\s+/);
  const hits: { task: Task; score: number }[] = [];
  for (const task of tasks) {
    if ((task.deletedAt !== null) !== trash) continue;
    let entry = index.get(task);
    if (!entry) {
      const title = fold(task.title);
      entry = { title, text: title + " " + fold(htmlToText(task.notes)) };
      index.set(task, entry);
    }
    const { title, text } = entry;
    if (!words.every((word) => text.includes(word))) continue;
    const score = title === phrase ? 3 : title.includes(phrase) ? 2 : words.every((word) => title.includes(word)) ? 1 : 0;
    hits.push({ task, score });
  }
  return hits.sort((a, b) => b.score - a.score || Number(!!a.task.completedAt) - Number(!!b.task.completedAt)).map((hit) => hit.task);
}
