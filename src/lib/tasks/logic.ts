import { addDays, dayKey, parseDay, startOfDay } from "../calendar/dates";
import { intlLocale, t } from "../i18n";
import type { Priority, Task, TaskSort, TaskView } from "./types";

/**
 * What the task lists are made of, apart from the screen: which tasks a view holds, the sections
 * they fall into, the order inside them, and what the date next to a task says.
 */

const pad = (n: number) => String(n).padStart(2, "0");
export const clockOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** The day `n` days from `now`, as YYYY-MM-DD. */
export const dayFrom = (now: Date, n: number) => dayKey(addDays(startOfDay(now), n));

/** Never prefill an elapsed hour on today's date, or change an explicitly chosen day. */
export function suggestTaskTime(now: Date, due: string | null) {
  const today = dayFrom(now, 0);
  if (now.getHours() === 23) {
    if (!due) return { due: dayFrom(now, 1), time: "00:00" };
    return { due, time: due === today ? "23:59" : "23:00" };
  }
  const next = new Date(now);
  next.setHours(now.getHours() + 1, 0, 0, 0);
  return { due: due ?? today, time: clockOf(next) };
}

/** Whole days from today to the task's day (negative: before today). */
export function daysAway(due: string, now: Date) {
  return Math.round((parseDay(due).getTime() - startOfDay(now).getTime()) / 86_400_000);
}

export const isOpen = (task: Task) => task.completedAt === null && task.deletedAt === null;
const isDone = (task: Task) => task.completedAt !== null && task.deletedAt === null;

/** Late: its day is over, or today's time for it has passed. Drawn in red. */
export function isOverdue(task: Pick<Task, "due" | "time" | "completedAt">, now: Date) {
  if (!task.due || task.completedAt !== null) return false;
  const away = daysAway(task.due, now);
  return away < 0 || (away === 0 && !!task.time && task.time < clockOf(now));
}

/** The open tasks a view lists, from every list; "completed" and "trash" list theirs. The Inbox has every open task. */
export function inView(task: Task, view: TaskView, now: Date) {
  if (view === "trash") return task.deletedAt !== null;
  if (view === "completed") return isDone(task);
  if (!isOpen(task)) return false;
  if (view === "inbox") return true;
  if (!task.due) return false;
  return daysAway(task.due, now) <= (view === "today" ? 0 : 6);
}

/** The lists picked as a filter let a task through: any of them holds it, or none is picked. */
export const passesFilter = (task: Task, filter: string[]) => !filter.length || (task.listId !== null && filter.includes(task.listId));

/** The number next to a view in the sidebar: what's still to do there. */
export const viewCount = (tasks: Task[], view: TaskView, now: Date) => tasks.filter((x) => inView(x, view, now)).length;

/** The number next to a list: its open tasks in the view that's open (in Completed and Trash, all of them). */
export function listCount(tasks: Task[], listId: string, view: TaskView, now: Date) {
  const within = view === "completed" || view === "trash" ? "inbox" : view;
  return tasks.filter((x) => x.listId === listId && inView(x, within, now)).length;
}

/** "🌱Garden" → 🌱 and Garden: a list's emoji is drawn in place of its icon. */
export function splitEmoji(text: string): { emoji: string | null; name: string } {
  const m = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:\uFE0F|\u20E3|\p{Emoji_Modifier}|\u200D(?:\p{Extended_Pictographic}|\p{Regional_Indicator})|\p{Regional_Indicator})*)\s*(.*)$/u.exec(text.trim());
  return m && m[2] ? { emoji: m[1], name: m[2] } : { emoji: null, name: text.trim() };
}

/* ---------------------------------- Order ---------------------------------- */

const byDay = (a: Task, b: Task) => {
  if (a.due !== b.due) return !a.due ? 1 : !b.due ? -1 : a.due < b.due ? -1 : 1;
  // A time first, in its order; then the rest of that day.
  if (a.time !== b.time) return !a.time ? 1 : !b.time ? -1 : a.time < b.time ? -1 : 1;
  return 0;
};
const byPriority = (a: Task, b: Task) => b.priority - a.priority;
const byHand = (a: Task, b: Task) => a.order - b.order || b.createdAt - a.createdAt;

export function compareTasks(sort: TaskSort): (a: Task, b: Task) => number {
  if (sort === "manual") return byHand;
  if (sort === "priority") return (a, b) => byPriority(a, b) || byDay(a, b) || byHand(a, b);
  if (sort === "title") {
    const collator = new Intl.Collator(intlLocale(), { sensitivity: "base", numeric: true });
    return (a, b) => collator.compare(a.title, b.title) || byHand(a, b);
  }
  return (a, b) => byDay(a, b) || byPriority(a, b) || byHand(a, b);
}

/** An order that puts a task between these two neighbours (either may be missing). */
export function orderBetween(prev: number | undefined, next: number | undefined) {
  if (prev === undefined && next === undefined) return 0;
  if (prev === undefined) return next! - 1024;
  if (next === undefined) return prev + 1024;
  return prev < next ? (prev + next) / 2 : prev;
}

/** The order of a new task: above every other. */
export const topOrder = (tasks: Task[]) => (tasks.length ? Math.min(...tasks.map((x) => x.order)) - 1024 : 0);

/** What a sort orders tasks by before the order set by hand; null when nothing is left to the hand (by title). */
function beforeHand(sort: TaskSort): ((a: Task, b: Task) => number) | null {
  if (sort === "manual") return () => 0;
  if (sort === "date") return (a, b) => byDay(a, b) || byPriority(a, b);
  if (sort === "priority") return (a, b) => byPriority(a, b) || byDay(a, b);
  return null;
}

/** Tasks can be dragged into an order of their own: in every sort but by title. */
export const sortKeepsHand = (sort: TaskSort) => beforeHand(sort) !== null;

/** A task as it is once dropped into a section: with the day or priority the section gives. */
export function droppedInto(section: TaskSection, task: Task): Task {
  return {
    ...task,
    ...(section.drop?.due !== undefined && section.drop.due !== task.due ? { due: section.drop.due, ...(section.drop.due === null ? { time: null, repeat: null } : {}) } : {}),
    ...(section.drop?.priority !== undefined ? { priority: section.drop.priority } : {}),
  };
}

/**
 * Where a task dragged into a section lands, and the orders that keep it there. `tasks` are the
 * section's as drawn (the dragged one may be among them), `task` the dragged one as it will be
 * once dropped. It goes before `beforeId` (null: at the end), moved only as far as the sort makes
 * it: a task sorted by date stays among those of its day and priority, the way the list shows them.
 * `before` is the task it ends up above (null: the last), and `orders` the orders that change.
 */
export function dropPlace(tasks: Task[], task: Task, sort: TaskSort, beforeId: string | null): { before: string | null; orders: Record<string, number> } | null {
  const ranks = beforeHand(sort);
  if (!ranks) return null;
  const rest = tasks.filter((x) => x.id !== task.id);
  // Over itself it stays where it is: before the one after it.
  const own = tasks.findIndex((x) => x.id === task.id);
  if (own >= 0 && beforeId === task.id) beforeId = tasks[own + 1]?.id ?? null;
  // The section is in its sort's order, so those that must stay above come first, then the ones it ties with.
  const lo = rest.filter((x) => ranks(x, task) < 0).length;
  const hi = rest.length - rest.filter((x) => ranks(x, task) > 0).length;
  const at = beforeId === null ? rest.length : rest.findIndex((x) => x.id === beforeId);
  const index = Math.min(Math.max(at < 0 ? rest.length : at, lo), hi);
  const before = rest[index]?.id ?? null;
  // Back where it was: nothing changes.
  if (own === index) return { before, orders: {} };

  const group = rest.slice(lo, hi);
  const i = index - lo;
  const prev = group[i - 1];
  const next = group[i];
  if (!prev && !next) return { before, orders: {} };
  const order = orderBetween(prev?.order, next?.order);
  if (!prev || !next || (prev.order < order && order < next.order)) return { before, orders: { [task.id]: order } };
  // No room between them (an import gives many tasks the same order): the ones it ties with get fresh orders, a step apart.
  const orders: Record<string, number> = {};
  [...group.slice(0, i), task, ...group.slice(i)].forEach((x, k) => {
    const fresh = group[0].order + k * 1024;
    if (fresh !== x.order) orders[x.id] = fresh;
  });
  return { before, orders };
}

/* --------------------------------- Sections -------------------------------- */

export interface TaskSection {
  key: string;
  title: string | null;
  /** Small text after the title (a day's date). */
  hint?: string;
  tasks: Task[];
  /** Ticked off: drawn muted, folds away. */
  done?: boolean;
  /** What a task dropped here takes on. */
  drop?: { due?: string | null; priority?: Priority };
}

const capital = (s: string) => s.charAt(0).toLocaleUpperCase(intlLocale()) + s.slice(1);
const weekday = (d: Date) => capital(new Intl.DateTimeFormat(intlLocale(), { weekday: "long" }).format(d));
const shortDate = (d: Date, now: Date) =>
  new Intl.DateTimeFormat(intlLocale(), { day: "numeric", month: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) }).format(d);

export function priorityLabel(p: Priority) {
  return p === 3 ? t("High priority") : p === 2 ? t("Medium priority") : p === 1 ? t("Low priority") : t("No priority");
}

/**
 * A view's tasks in their sections, the way TickTick lays them out: Today has what's late, today
 * and what was ticked off today; the next 7 days one section a day; the Inbox everything, in
 * sections by date or priority as it's sorted. With lists picked as a filter, only their tasks.
 */
export function sectionsOf(all: Task[], view: TaskView, sort: TaskSort, now: Date, filter: string[] = []): TaskSection[] {
  const tasks = filter.length ? all.filter((x) => passesFilter(x, filter)) : all;
  const cmp = compareTasks(sort);
  const today = dayFrom(now, 0);
  const sections: TaskSection[] = [];
  const add = (s: TaskSection) => s.tasks.length && sections.push({ ...s, tasks: [...s.tasks].sort(cmp) });

  if (view === "trash") {
    return [{ key: "trash", title: null, tasks: tasks.filter((x) => x.deletedAt !== null).sort((a, b) => b.deletedAt! - a.deletedAt!) }].filter((s) => s.tasks.length);
  }

  if (view === "completed") {
    const done = tasks.filter(isDone).sort((a, b) => b.completedAt! - a.completedAt!);
    const days = new Map<string, Task[]>();
    for (const task of done) {
      const key = dayKey(new Date(task.completedAt!));
      days.set(key, [...(days.get(key) ?? []), task]);
    }
    return [...days].map(([key, list]) => {
      const away = daysAway(key, now);
      const title = away === 0 ? t("Today") : away === -1 ? t("Yesterday") : capital(new Intl.DateTimeFormat(intlLocale(), { weekday: "long", day: "numeric", month: "long", ...(parseDay(key).getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) }).format(parseDay(key)));
      return { key: `done-${key}`, title, tasks: list };
    });
  }

  const open = tasks.filter((x) => inView(x, view, now));
  const late = open.filter((x) => x.due && x.due < today);
  const later = open.filter((x) => !x.due || x.due >= today);

  if (view === "today" || view === "next7") {
    add({ key: "overdue", title: t("Overdue"), tasks: late });
    const last = view === "today" ? 0 : 6;
    for (let n = 0; n <= last; n++) {
      const day = dayFrom(now, n);
      const date = parseDay(day);
      add({
        key: `day-${day}`,
        title: n === 0 ? t("Today") : n === 1 ? t("Tomorrow") : weekday(date),
        hint: view === "next7" ? shortDate(date, now) : undefined,
        tasks: later.filter((x) => x.due === day),
        drop: { due: day },
      });
    }
  } else if (sort === "date") {
    const away = (x: Task) => (x.due ? daysAway(x.due, now) : null);
    add({ key: "overdue", title: t("Overdue"), tasks: late });
    add({ key: "today", title: t("Today"), tasks: later.filter((x) => away(x) === 0), drop: { due: today } });
    add({ key: "tomorrow", title: t("Tomorrow"), tasks: later.filter((x) => away(x) === 1), drop: { due: dayFrom(now, 1) } });
    add({ key: "week", title: t("Next 7 days"), tasks: later.filter((x) => { const a = away(x); return a !== null && a >= 2 && a <= 6; }) });
    add({ key: "later", title: t("Later"), tasks: later.filter((x) => { const a = away(x); return a !== null && a > 6; }) });
    add({ key: "nodate", title: t("No date"), tasks: later.filter((x) => !x.due), drop: { due: null } });
  } else if (sort === "priority") {
    for (const p of [3, 2, 1, 0] as Priority[]) add({ key: `p${p}`, title: priorityLabel(p), tasks: open.filter((x) => x.priority === p), drop: { priority: p } });
  } else {
    add({ key: "all", title: null, tasks: open });
  }

  // What was ticked off goes last: in Today and the 7 days what was done today of theirs, in the Inbox all of it.
  const done = tasks
    .filter(isDone)
    .filter((x) => (view === "inbox" ? true : dayKey(new Date(x.completedAt!)) === today && !!x.due && daysAway(x.due, now) <= (view === "today" ? 0 : 6)))
    .sort((a, b) => b.completedAt! - a.completedAt!);
  if (done.length) sections.push({ key: "done", title: t("Completed"), tasks: done, done: true });
  return sections;
}

/* ----------------------------------- Dates ---------------------------------- */

/** "14:30" the way the reader's language writes it. */
export function formatClock(time: string) {
  const [h, m] = time.split(":").map(Number);
  return new Intl.DateTimeFormat(intlLocale(), { hour: "numeric", minute: "2-digit" }).format(new Date(2000, 0, 1, h, m));
}

/** What the date next to a task says: Yesterday, Today, Tomorrow, a weekday this week, else the date; and the time. */
export function dueLabel(task: Pick<Task, "due" | "time">, now: Date) {
  if (!task.due) return "";
  const away = daysAway(task.due, now);
  const date = parseDay(task.due);
  const day =
    away === 0 ? t("Today") : away === 1 ? t("Tomorrow") : away === -1 ? t("Yesterday") : away > 1 && away <= 6 ? weekday(date) : shortDate(date, now);
  return task.time ? `${day} ${formatClock(task.time)}` : day;
}

/** The day on the date button in a task's details: "Wed, 11 Nov". */
export function longDueLabel(task: Pick<Task, "due" | "time">, now: Date) {
  if (!task.due) return "";
  const date = parseDay(task.due);
  const away = daysAway(task.due, now);
  const day =
    away === 0
      ? t("Today")
      : away === 1
        ? t("Tomorrow")
        : new Intl.DateTimeFormat(intlLocale(), { weekday: "short", day: "numeric", month: "numeric", ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) }).format(date);
  return task.time ? `${day}, ${formatClock(task.time)}` : day;
}

/* --------------------------------- Quick add -------------------------------- */

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  nedeli: 0, pondeli: 1, utery: 2, stredu: 3, ctvrtek: 4, patek: 5, sobotu: 6,
};
const DAY_WORDS: Record<string, number> = { today: 0, dnes: 0, tomorrow: 1, zitra: 1, pozitri: 2 };
const PRIORITY_WORDS: Record<string, Priority> = { "!high": 3, "!vysoka": 3, "!medium": 2, "!stredni": 2, "!low": 1, "!nizka": 1 };

/**
 * A task typed in one line: words at its end can say when and how important it is, the way
 * TickTick reads them. "Call the plumber tomorrow 9:00 !high" is due tomorrow at nine, high
 * priority. Only the end is read, so "Tell her I'm not coming today, after all" keeps its words.
 */
export function parseQuickAdd(text: string, now: Date, defaultDue?: string | null): { title: string; due?: string; time?: string; priority?: Priority } {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const out: { due?: string; time?: string; priority?: Priority } = {};
  while (words.length > 1) {
    const word = fold(words[words.length - 1]);
    const prev = fold(words[words.length - 2]);
    const withTime = /^(v|ve|at)$/.test(prev) && words.length > 2;
    const clock = /^(\d{1,2})(?:([:.])(\d{2}))?$/.exec(word);
    const weekday = WEEKDAYS[word];
    if (Object.hasOwn(DAY_WORDS, word) && out.due === undefined) out.due = dayFrom(now, DAY_WORDS[word]);
    else if (Object.hasOwn(WEEKDAYS, word) && out.due === undefined && words.length > 2 && /^(v|ve|on)$/.test(prev)) {
      out.due = dayFrom(now, (weekday - now.getDay() + 7) % 7 || 7);
      words.pop();
    } else if (Object.hasOwn(PRIORITY_WORDS, word) && out.priority === undefined) out.priority = PRIORITY_WORDS[word];
    else if (clock && !out.time && Number(clock[1]) < 24 && Number(clock[3] ?? 0) < 60 &&
      (withTime || clock[2] === ":" || (clock[2] === "." && Object.hasOwn(DAY_WORDS, prev)))) {
      // Keep bare numbers and dotted versions like "release 2.10" in the title.
      out.time = `${pad(Number(clock[1]))}:${clock[3] ?? "00"}`;
      if (withTime) words.pop();
    } else break;
    words.pop();
  }
  if (out.time && !out.due) out.due = defaultDue ?? dayFrom(now, 0);
  return { title: words.join(" "), ...out };
}

/** Only opt out for the recognized words in this draft. A new ending can still set a date. */
export function quickPreview(text: string, now: Date, defaultDue: string | null, literalEnding?: string) {
  const suggested = parseQuickAdd(text, now, defaultDue);
  const title = text.trim().replace(/\s+/g, " ");
  const ending = title.slice(suggested.title.length).trimStart();
  const literal = !!ending && ending === literalEnding;
  return { ending, literal, parsed: literal ? { title } : suggested };
}
