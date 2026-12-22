"use client";

import { AlignLeft, ArchiveRestore, ArrowUp, CalendarDays, Check, ChevronDown, ChevronRight, CircleCheckBig, CircleSlash, GripVertical, Inbox, Plus, Repeat, Sun, Sunrise, Tag, Trash2, Undo2, X, type LucideIcon } from "lucide-react";
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from "motion/react";
import { ContextMenu, Dialog, DropdownMenu } from "radix-ui";
import { flushSync } from "react-dom";
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { create } from "zustand";
import { t, tn } from "@/lib/i18n";
import { DESCRIPTION_HTML_LIMIT, descriptionHtml } from "@/lib/tasks/description";
import { DraftDescription } from "./draft-description";
import { dayFrom, dropPlace, droppedInto, dueLabel, isOverdue, quickPreview, priorityLabel, sectionsOf, type TaskSection } from "@/lib/tasks/logic";
import { canReorder, categoriesOf, isFolded, pickedWith, sortOf, useTasks, useTaskDraft, type QuickDraft, type BulkPatch } from "@/lib/tasks/store";
import { PRIORITIES, TASK_TITLE_LIMIT, TRASH_DAYS, type Priority, type Task, type TaskView } from "@/lib/tasks/types";
import { useNow } from "@/lib/use-now";
import { track } from "@/lib/usage";
import { useBackButton } from "@/lib/back-button";
import { EDGE } from "@/lib/gestures";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";
import { confirmAction } from "../confirm";
import { ListSkeleton } from "../skeleton";
import { menuContentClass, menuItemClass, subTriggerClass } from "../ui";
import { confirmTaskDeletion, DatePicker, ListIcon, PriorityFlag, PriorityMenu, TaskCheck, TextSaveStatus } from "./task-bits";

/** What a dragged task carries (a type of its own, so mail drops ignore it). */
export const TASK_DRAG = "application/x-kolbaba-task";

/** The task being dragged, and where it would land. */
export const useTaskDrag = create<{ id: string | null; over: { section: string; before: string | null } | null }>(() => ({ id: null, over: null }));

export const isTaskDrag = (e: DragEvent) => e.dataTransfer.types.includes(TASK_DRAG);

/** A drop here changes something about the task: its day, priority, done or not. */
export function changesTask(section: TaskSection, task: Task) {
  return (
    (section.drop?.due !== undefined && section.drop.due !== task.due) ||
    (section.drop?.priority !== undefined && section.drop.priority !== task.priority) ||
    !!section.done !== (task.completedAt !== null)
  );
}

/** Where a dragged task may go: a new place in its own section, or a section that gives it something. */
const acceptsDrop = (reorder: boolean, section: TaskSection, task: Task) => (reorder && section.tasks.some((x) => x.id === task.id)) || changesTask(section, task);

export function viewTitle(view: TaskView) {
  return view === "today" ? t("Today") : view === "next7" ? t("Next 7 days") : view === "inbox" ? t("Inbox@@tasks") : view === "completed" ? t("Completed") : t("Trash");
}

/** A view's title as it's shown on top. */
export function useViewTitle() {
  return viewTitle(useTasks((s) => s.view));
}

/** The lists picked as a filter, beside the title: each can be taken off, or all at once. */
export function FilterChips({ className }: { className?: string }) {
  const filter = useTasks((s) => s.filter);
  const lists = useTasks((s) => s.lists);
  const { toggleFilter, clearFilter } = useTasks.getState();
  const picked = filter.map((id) => lists.find((l) => l.id === id)).filter((l) => !!l);
  if (!picked.length) return null;
  return (
    <div className={cn("flex min-w-0 items-center gap-1", className)}>
      <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto">
      {picked.map((l) => (
        <button
          key={l.id}
          onClick={() => toggleFilter(l.id)}
          aria-label={t("Remove {list} from the filter", { list: l.name })}
          className="group/chip flex h-7 pointer-coarse:h-10 max-w-[200px] shrink-0 items-center gap-1.5 rounded-full bg-accent-soft pr-2 pl-2.5 text-[12.5px] font-medium text-accent-text transition-colors hover:bg-accent-soft/70"
        >
          <span className="inline-flex shrink-0 items-center">
            <ListIcon list={l} size={13} />
          </span>
          <span className="truncate">{l.name}</span>
          <X size={13} className="shrink-0 opacity-60 group-hover/chip:opacity-100" />
        </button>
      ))}
      </div>
      {picked.length > 1 && (
        <button onClick={clearFilter} className="h-7 pointer-coarse:h-11 shrink-0 rounded-full px-2 whitespace-nowrap text-[12.5px] text-ink-3 transition-colors hover:bg-hover hover:text-ink">
          {t("Show all")}
        </button>
      )}
    </div>
  );
}

/** The tasks on screen from top to bottom, folded sections left out: what J and K step through and a Shift-click picks across. */
export function shownIds() {
  const s = useTasks.getState();
  return sectionsOf(s.tasks, s.view, sortOf(s.sorts, s.view), new Date(), s.filter)
    .filter((sec) => !isFolded(s.folded, s.view, sec))
    .flatMap((sec) => sec.tasks.map((x) => x.id));
}

/** After a change to the picked tasks, only those still on screen stay picked (a new day can take some out of the view). */
export function keepShown() {
  const { checked, setChecked } = useTasks.getState();
  const shown = new Set(shownIds());
  if (checked.some((id) => !shown.has(id))) setChecked(checked.filter((id) => shown.has(id)));
}

/** The sections on screen now, as they're drawn. */
export function useSections() {
  const tasks = useTasks((s) => s.tasks);
  const view = useTasks((s) => s.view);
  const sort = useTasks((s) => sortOf(s.sorts, s.view));
  const filter = useTasks((s) => s.filter);
  const now = useNow();
  return useMemo(() => sectionsOf(tasks, view, sort, new Date(now), filter), [tasks, view, sort, now, filter]);
}

/* ---------------------------------- List ---------------------------------- */

/** The list of a view: the line to add a task, then its sections. */
export function TaskList({ mobile }: { mobile?: boolean }) {
  const view = useTasks((s) => s.view);
  const ready = useTasks((s) => s.ready);
  const failed = useTasks((s) => s.loadFailed);
  const sections = useSections();
  const moreCompleted = useTasks((s) => s.moreCompleted && s.view === "completed");
  const loadingMore = useTasks((s) => s.loadingMore);
  const adds = view !== "completed" && view !== "trash";
  const composing = useTasks((s) => mobile && adds && s.addFocus > 0);
  const none = !sections.some((s) => s.tasks.length);
  const empty = ready && none;
  const scroller = useRef<HTMLDivElement>(null);
  const overdue = sections[0]?.key === "overdue" ? sections[0].tasks.length : 0;
  const placed = useRef<string | null>(null);
  const filterKey = useTasks((s) => s.filter.join());

  // Today and the 7 days open at today, not at the top of a long pile of what's overdue: that waits above,
  // a scroll up away. Once each time the view opens, so a scroll of your own stays where you put it.
  useLayoutEffect(() => {
    if (placed.current === `${view}|${filterKey}` || !ready) return;
    placed.current = `${view}|${filterKey}`;
    const box = scroller.current;
    if (!box) return;
    box.scrollTop = 0;
    if (!overdue || (view !== "today" && view !== "next7")) return;
    const next = box.querySelector<HTMLElement>('[data-section="overdue"] + [data-section]');
    // A bit of the last overdue task still shows on top, so it's clear there's more above.
    if (next) box.scrollTop = next.getBoundingClientRect().top - box.getBoundingClientRect().top - 28;
  }, [view, filterKey, ready, overdue]);

  // While a finger holds a task, the list stays still under it: the finger moves the task, not the list.
  useEffect(() => {
    const box = scroller.current;
    if (!mobile || !box) return;
    const still = (e: TouchEvent) => {
      if (holding) e.preventDefault();
    };
    box.addEventListener("touchmove", still, { passive: false });
    return () => box.removeEventListener("touchmove", still);
  }, [mobile]);

  // Blurring quick entry collapses its controls and moves the button or row under
  // the finger between mousedown and click. Keep it still until the click lands.
  const typingAbove = (e: MouseEvent<HTMLDivElement>) => {
    const field = document.activeElement;
    if (!(field instanceof HTMLTextAreaElement) || !field.hasAttribute("data-quick-add") || field.value) return;
    if (!e.currentTarget.contains(field) || !e.currentTarget.contains(e.target as Node) || field.form?.contains(e.target as Node)) return;
    return field;
  };

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onMouseDownCapture={(e) => { if (e.button === 0 && typingAbove(e)) e.preventDefault(); }}
      onClickCapture={(e) => typingAbove(e)?.blur()}
    >
      {adds && !mobile && <QuickAdd view={view} />}
      {composing ? <PhoneQuickAdd view={view} /> : <TaskStatus />}
      {view === "trash" && sections.length > 0 && (
        <p className="shrink-0 px-5 pb-2 text-[12.5px] text-ink-3">{t("Tasks in Trash are deleted for good after {days} days.", { days: TRASH_DAYS })}</p>
      )}
      <div
        ref={scroller}
        data-task-scroller
        className={cn("min-h-0 flex-1 overflow-y-auto pb-24 keyboard:pb-2", mobile ? "px-1.5" : "px-3")}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) useTaskDrag.setState({ over: null });
        }}
      >
        {!ready && none && failed ? null : !ready && none ? <ListSkeleton shape="task" rows={6} /> : empty ? <Empty view={view} mobile={mobile} /> : sections.map((s) => <Section key={s.key} section={s} mobile={mobile} />)}
        {moreCompleted && (
          <div className="flex justify-center py-3">
            <button
              onClick={() => void useTasks.getState().loadMore()}
              disabled={loadingMore}
              className="h-8 rounded-[10px] px-3 text-[13px] font-medium text-ink-2 shadow-[inset_0_0_0_0.5px_var(--line)] hover:bg-hover hover:text-ink disabled:opacity-60"
            >
              {loadingMore ? t("Loading…") : t("Show older")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Empty({ view, mobile }: { view: TaskView; mobile?: boolean }) {
  const filtered = useTasks((s) => s.filter.length > 0);
  const [Icon, title, body]: [typeof Sun, string, string] =
    filtered && view !== "trash" && view !== "completed"
      ? [Tag, t("Nothing here from the picked categories"), mobile ? t("Tap + below to add a task, or change the category filter.") : t("Add a task above, or pick other categories in the sidebar.")]
      : view === "today"
      ? [Sun, t("Nothing left for today"), mobile ? t("Tap + below to add a task.") : t("Add a task above, or enjoy the day.")]
      : view === "next7"
        ? [CalendarDays, t("Nothing in the next 7 days"), t("Tasks with a day this week show up here.")]
        : view === "inbox"
          ? [Inbox, t("No tasks yet"), mobile ? t("Tap + below to add a task.") : t("Type one above and press Enter. Words like “tomorrow” or “!high” at its end set its day and priority.")]
          : view === "completed"
            ? [CircleCheckBig, t("Nothing completed yet"), t("Tasks you tick off wait here.")]
            : [Trash2, t("Trash is empty"), t("Deleted tasks wait here for {days} days.", { days: TRASH_DAYS })];
  return (
    <div className="mx-auto flex max-w-[320px] flex-col items-center px-6 pt-[12vh] text-center">
      <span className="mb-3 flex size-12 items-center justify-center rounded-[16px] bg-accent-soft text-accent-text">
        <Icon size={22} strokeWidth={1.8} />
      </span>
      <div className="text-[15px] font-semibold">{title}</div>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-3">{body}</p>
    </div>
  );
}

/* --------------------------------- Quick add -------------------------------- */

/** Each submission keeps its own text until the server confirms it. */
function TaskStatus({ inSheet = false }: { inSheet?: boolean }) {
  const failed = useTasks((s) => s.loadFailed);
  const submissions = useTasks((s) => s.submissions);
  const textEdits = useTasks((s) => s.textEdits);
  const selected = useTasks((s) => s.selectedId && s.tasks.some((task) => task.id === s.selectedId) ? s.selectedId : null);
  const last = useTasks((s) => s.lastAdded);
  const lists = useTasks((s) => s.lists);
  const { refresh, discard, retry, copySubmission, select } = useTasks.getState();
  const [editing, setEditing] = useState<Task | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [outside, setOutside] = useState<Task | null>(null);
  const now = new Date(useNow());

  const saving = submissions.some((x) => x.saving);
  useEffect(() => {
    // Don't move the list for a save that finishes almost immediately.
    const timer = setTimeout(() => setWaiting(saving), saving ? 350 : 0);
    return () => clearTimeout(timer);
  }, [saving]);

  useEffect(() => {
    if (!last) return;
    const remaining = last.until - Date.now();
    if (remaining <= 0) return;
    const task = useTasks.getState().tasks.find((x) => x.id === last.id);
    const frame = requestAnimationFrame(() => {
      const row = document.querySelector<HTMLElement>(`[data-task="${CSS.escape(last.id)}"]`);
      const box = row?.closest("[data-task-scroller]")?.getBoundingClientRect();
      const bounds = row?.getBoundingClientRect();
      if (!inSheet && row && box && bounds && bounds.top >= box.top && bounds.bottom <= box.bottom) {
        setOutside(null);
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
          row.animate([{ backgroundColor: "var(--accent-soft)" }, { backgroundColor: "transparent" }], 900);
        }
      } else setOutside(task ?? null);
    });
    const timer = setTimeout(() => {
      setOutside(null);
      useTasks.setState({ lastAdded: null });
    }, remaining);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [last, inSheet]);

  return (
    <div className={cn("mx-3 overflow-y-auto text-[13px]", inSheet ? "min-h-0 max-h-[min(100px,30dvh)]" : "max-h-[35%] shrink-0")} role="status" aria-live="polite">
      {failed && (
        <div className="flex items-center justify-between gap-2 text-danger">
          {t("Couldn't load tasks.")}
          <button className="min-h-11 px-2 font-semibold" onClick={() => void refresh()}>{t("Try again")}</button>
        </div>
      )}
      {Object.keys(textEdits).map((id) => id !== selected && <TextSaveStatus key={id} id={id} />)}
      {submissions.map(({ task, saving, reason, conflict }) => saving && !waiting ? null : (
        <div key={task.id} className="mb-1 rounded-xl bg-hover px-2">
          <div className="flex items-center gap-1.5 pt-1.5 font-medium">
            {task.priority > 0 && <PriorityFlag priority={task.priority} size={14} />}
            <span className="truncate">{task.title}</span>
          </div>
          <div className={cn("truncate", saving ? "text-ink-2" : "text-danger")}>
            {[saving ? t("Saving…") : conflict ? t("A different version was saved.") : t("Not saved"), reason, dueLabel(task, now), lists.find((l) => l.id === task.listId)?.name].filter(Boolean).join(" · ")}
          </div>
          {!saving && (
            <div className="flex items-center gap-1">
              <button onClick={() => setEditing(task)} className="min-h-11 px-1.5 font-semibold">{t("Edit")}</button>
              <button onClick={() => conflict ? copySubmission(task.id) : retry(task.id)} className="min-h-11 px-1.5 font-semibold text-accent-text">
                {conflict ? t("Save as new task") : t("Try again")}
              </button>
              <button
                aria-label={t("Discard")}
                className="ml-auto flex size-11 shrink-0 items-center justify-center"
                onClick={() => confirmAction({ title: t("Discard this unsaved task?"), message: task.title, confirmLabel: t("Discard"), onConfirm: () => discard(task.id) })}
              ><X size={16} /></button>
            </div>
          )}
        </div>
      ))}
      {editing && <RetryEditor task={editing} close={() => setEditing(null)} />}
      {outside && outside.id === last?.id && (
        <div className="mb-1 flex items-center gap-2 rounded-xl bg-accent-soft pl-3 text-accent-text">
          <div className="min-w-0 flex-1 py-1.5">
            <div className="truncate font-medium">{t("Saved")} · {outside.title}</div>
            <div className="truncate">{dueLabel(outside, now) || t("No date")} · {lists.find((l) => l.id === outside.listId)?.name ?? t("No category")}</div>
          </div>
          <button className="min-h-11 shrink-0 px-3 font-semibold" onClick={() => { if (inSheet) closeQuickAdd(); select(outside.id); useTasks.setState({ lastAdded: null }); setOutside(null); }}>{t("Open task")}</button>
        </div>
      )}
    </div>
  );
}

/** Edit a failed submission separately so the next task can stay in quick entry. */
function RetryEditor({ task, close }: { task: Task; close: () => void }) {
  const [draft, setDraft] = useState(task);
  const title = draft.title.trim();
  const missingList = useTasks((s) => draft.listId !== null && !s.lists.some((list) => list.id === draft.listId));
  const saved = useTasks((s) => s.tasks.find((item) => item.id === task.id));
  const tooLong = title.length > TASK_TITLE_LIMIT;
  const ready = !!title && !tooLong && !missingList;
  useBackButton(true, close);
  const submit = () => {
    if (!ready) return;
    useTasks.getState().retry(task.id, { ...draft, title });
    close();
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content
          data-no-swipe
          aria-describedby={undefined}
          className="keyboard-sheet fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[90dvh] max-w-lg overflow-y-auto overscroll-contain rounded-t-[22px] bg-solid px-3 pt-1 pb-[max(12px,var(--safe-bottom))] text-ink shadow-[var(--shadow-float)] outline-none keyboard:pb-1 min-[900px]:bottom-auto min-[900px]:top-1/2 min-[900px]:-translate-y-1/2 min-[900px]:rounded-[22px]"
        >
          <div className="flex items-center justify-between pl-2">
            <Dialog.Title className="font-semibold">{t("Edit unsaved task")}</Dialog.Title>
            <Dialog.Close aria-label={t("Close")} className="flex size-11 items-center justify-center rounded-full hover:bg-hover"><X size={18} /></Dialog.Close>
          </div>
          {saved && <p className="px-2 pb-2 text-[13px] text-ink-2">{t("Saved")} · {saved.title} · {dueLabel(saved, new Date()) || t("No date")}</p>}
          <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <textarea
              rows={2}
              aria-label={t("Title")}
              aria-invalid={tooLong}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value.replace(/[\r\n]+/g, " ") })}
              enterKeyHint="send"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  submit();
                }
              }}
              className="block w-full resize-none rounded-xl bg-hover px-2 py-2 text-[16px] leading-5 outline-none focus:ring-1 focus:ring-accent"
            />
            {tooLong && <div role="alert" className="px-2 text-[13px] text-danger">{t("Shorten the title to {limit} characters.", { limit: TASK_TITLE_LIMIT })}</div>}
            <div className="flex items-center gap-1 text-[13px]">
              <TaskOptions date={{ due: draft.due, time: draft.time, repeat: draft.repeat }} priority={draft.priority} listId={draft.listId} pick={({ date, ...patch }) => setDraft((d) => ({ ...d, ...date, ...patch }))} />
            </div>
            <button type="submit" disabled={!ready} onMouseDown={(e) => e.preventDefault()} className="press h-11 w-full rounded-xl bg-accent text-[15px] font-medium text-on-accent disabled:opacity-50">
              {saved ? t("Save") : t("Try again")}
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function closeQuickAdd() {
  useTasks.setState({ addFocus: 0 });
}

function PhoneQuickAdd({ view }: { view: TaskView }) {
  useBackButton(true, closeQuickAdd);
  return (
    <Dialog.Root open onOpenChange={(open) => !open && closeQuickAdd()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 dark:bg-black/65" />
        <Dialog.Content
          data-no-swipe
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="keyboard-sheet fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90dvh] max-w-lg flex-col overflow-y-auto overscroll-contain rounded-t-[22px] bg-solid pt-2 pb-[max(8px,var(--safe-bottom))] text-ink shadow-[var(--shadow-float)] outline-none keyboard:pb-1"
        >
          <Dialog.Title className="sr-only">{t("New task")}</Dialog.Title>
          <TaskStatus inSheet />
          <QuickAdd view={view} mobile />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function QuickAdd({ view, mobile }: { view: TaskView; mobile?: boolean }) {
  const now = new Date(useNow());
  const draft = useTaskDraft();
  const { text } = draft;
  const focus = useTasks((s) => s.addFocus);
  const filter = useTasks((s) => s.filter);
  const lists = useTasks((s) => s.lists);
  const listId = draft.listId !== undefined ? draft.listId : filter.length === 1 ? filter[0] : null;
  const list = lists.find((l) => l.id === listId);
  const input = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (!focus) return;
    input.current?.focus({ preventScroll: true });
    if (!mobile) closeQuickAdd();
  }, [focus, mobile]);

  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    const resize = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
      if (el === document.activeElement && el.selectionStart === el.value.length) el.scrollTop = el.scrollHeight;
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (el.parentElement) observer.observe(el.parentElement);
    return () => observer.disconnect();
  }, [text]);

  const base = draft.date ?? { due: view === "inbox" ? null : dayFrom(now, 0), time: null, repeat: null };
  const { ending, literal, parsed } = quickPreview(text, now, base.due, draft.literalEnding);
  const date = parsed.due !== undefined ? { due: parsed.due, time: parsed.time ?? base.time, repeat: base.repeat } : base;
  const priority = parsed.priority ?? draft.priority ?? 0;
  const tooLong = parsed.title.length > TASK_TITLE_LIMIT;
  const missingList = listId !== null && !list;
  const notes = descriptionHtml(draft.description);
  const tooLarge = notes.length > DESCRIPTION_HTML_LIMIT;
  const ready = !!parsed.title && !tooLong && !missingList && !tooLarge;
  const changeDescription = (patch: Partial<QuickDraft>) => {
    // When shortening a title, move recognized suffixes into the controls.
    if (patch.text === undefined) useTaskDraft.setState({ date: base, listId, ...patch });
    else {
      useTaskDraft.setState({ date, priority, listId, ...patch });
      input.current?.focus({ preventScroll: true });
    }
  };
  const pick = (patch: Partial<QuickDraft>) => {
    // A category change must not consume the typed date. Commit a suggestion only
    // when the user explicitly replaces a recognized date or priority.
    const overrides = (patch.date && parsed.due !== undefined) ||
      (patch.priority !== undefined && parsed.priority !== undefined);
    if (overrides) {
      // The remaining title can itself end in a day (e.g. "Compare today tomorrow").
      const remaining = quickPreview(parsed.title, now, base.due).ending;
      useTaskDraft.setState({ text: parsed.title, literalEnding: remaining || undefined, date, priority, listId, ...patch });
    } else {
      useTaskDraft.setState({ date: base, priority: draft.priority ?? 0, listId, ...patch });
    }
    if (!mobile || !parsed.title) requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  };

  const submit = () => {
    if (!ready || useTaskDraft.getState() !== draft) return;
    useTasks.getState().add({ title: parsed.title, notes, ...date, priority, listId });
    if (parsed.due !== undefined || parsed.priority !== undefined) track("taskQuick");
    useTaskDraft.setState({ text: "" }, true);
    input.current?.focus({ preventScroll: true });
  };

  // Some phone keyboards send a line break without a corresponding Enter key.
  useEffect(() => {
    const field = input.current;
    if (!mobile || !field) return;
    const beforeInput = (event: InputEvent) => {
      if (event.isComposing || (event.inputType !== "insertLineBreak" && event.inputType !== "insertParagraph")) return;
      event.preventDefault();
      field.form?.requestSubmit();
    };
    field.addEventListener("beforeinput", beforeInput);
    return () => field.removeEventListener("beforeinput", beforeInput);
  }, [mobile]);

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); submit(); }}
      className={cn(
        "group/add shrink-0",
        mobile ? "px-3" : "mx-4 mb-2 rounded-[14px] bg-hover px-2 transition-shadow focus-within:bg-solid focus-within:shadow-[inset_0_0_0_1.5px_var(--accent)]",
      )}
    >
      <div className="flex items-start gap-2">
        {!mobile && <Plus size={16} className="mt-3.5 ml-1 shrink-0 text-ink-3" />}
        <textarea
          ref={input}
          data-no-swipe
          rows={1}
          value={text}
          onChange={(e) => {
            const value = e.target.value.replace(/[ \t]*[\r\n]+[ \t]*/g, " ");
            // Make room for the next task. A later retry or network response still gets its own receipt.
            if (mobile && useTasks.getState().lastAdded) useTasks.setState({ lastAdded: null });
            const literalEnding = draft.literalEnding && value.trimEnd().replace(/\s+/g, " ").endsWith(draft.literalEnding)
              ? draft.literalEnding : undefined;
            useTaskDraft.setState(value || draft.description || draft.priority !== undefined
              ? { ...draft, text: value, literalEnding, date: base, listId } : { text: "" }, true);
          }}
          onKeyDown={(e) => {
            if (!mobile && e.key === "Escape") e.currentTarget.blur();
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          enterKeyHint={mobile ? "send" : "next"}
          placeholder={mobile ? t("What needs doing?") : list ? (view === "inbox" ? t("Add a task to {list}", { list: list.name }) : t("Add a task to {list} for today", { list: list.name })) : view === "inbox" ? t("Add a task to the Inbox") : t("Add a task for today")}
          aria-label={t("New task")}
          aria-invalid={tooLong}
          data-quick-add
          className={cn("block max-h-28 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-3 leading-5 text-ink outline-none placeholder:text-ink-3", mobile ? cn("px-1.5 text-[17px] caret-accent", ending ? "min-h-11" : "min-h-16") : "text-[14px]")}
        />
        {mobile && <Dialog.Close type="button" aria-label={t("Close")} className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-hover"><X size={18} /></Dialog.Close>}
        {!mobile && ready && (
          <button type="submit" aria-label={t("Add task")} onMouseDown={(e) => e.preventDefault()} className="press -mr-1 flex size-11 shrink-0 items-center justify-center">
            <span className="flex size-9 items-center justify-center rounded-full bg-accent text-on-accent"><Check size={18} strokeWidth={2.5} /></span>
          </button>
        )}
      </div>
      {ending && (
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 text-[13px] hover:bg-hover"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            useTaskDraft.setState({ literalEnding: literal ? undefined : ending });
            input.current?.focus({ preventScroll: true });
          }}
        >
          <span className="truncate rounded-md bg-accent-soft px-1.5 py-1 text-accent-text">{ending}</span>
          <span className="ml-auto flex shrink-0 items-center gap-1 font-medium text-ink-2">
            {literal ? <Check size={15} /> : <Undo2 size={15} />}
            {literal ? t("Use suggestion") : t("Keep in title")}
          </span>
        </button>
      )}
      <DraftDescription title={parsed.title} description={draft.description} tooLarge={tooLarge} change={changeDescription} />
      <div className={cn(
        "items-center gap-1",
        mobile && draft.description !== undefined && "mt-1",
        mobile ? "text-[14px] max-[375px]:gap-0 max-[375px]:text-[13px]" : "border-t border-line text-[13px]",
        mobile || text || draft.date || draft.priority || draft.listId !== undefined ? "flex" : "hidden group-focus-within/add:flex group-has-[[data-state=open]]/add:flex",
      )}>
        <TaskOptions date={date} priority={priority} listId={listId} pick={pick} compact={mobile} />
        {mobile && draft.description === undefined && (
          <button type="button" aria-label={t("Task description")} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-hover"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const form = input.current?.form;
              flushSync(() => changeDescription({ description: "" }));
              form?.querySelector<HTMLTextAreaElement>("textarea:not([data-quick-add])")?.focus({ preventScroll: true });
            }}>
            <AlignLeft size={19} />
          </button>
        )}
        {mobile && ready && (
          <button type="submit" aria-label={t("Add task")} onMouseDown={(e) => e.preventDefault()} className="press ml-auto flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
            <ArrowUp size={23} strokeWidth={2.4} />
          </button>
        )}
      </div>
    </form>
  );
}

/** Shared by quick entry and the sheet for turning an email into a task. */
export function TaskOptions({ date, priority, listId, pick, compact }: {
  compact?: boolean;
  date: NonNullable<QuickDraft["date"]>;
  priority: Priority;
  listId: string | null;
  pick: (patch: Partial<Omit<QuickDraft, "text">>) => void;
}) {
  const now = new Date(useNow());
  const lists = useTasks((s) => s.lists);
  const list = lists.find((l) => l.id === listId);
  const loaded = useTasks((s) => s.ready || s.loadFailed);
  const dateId = useId();
  const label = list?.name ?? (listId === null ? t("No category") : loaded ? t("Choose a category") : t("Loading…"));
  return (
    <>
      <DatePicker value={date} onChange={(value) => pick({ date: value })}>
        <button type="button" aria-label={t("Date")} aria-describedby={dateId} className={cn("flex h-11 min-w-0 items-center gap-1.5 rounded-lg px-2 hover:bg-hover", compact && "order-[-2] min-w-[72px] font-medium max-[375px]:px-1", isOverdue({ ...date, completedAt: null }, now) ? "text-danger" : "text-accent-text")}>
          <CalendarDays size={compact ? 18 : 16} className="shrink-0" />
          <span id={dateId} className={compact ? "line-clamp-2 text-left leading-4" : "truncate"}>{date.due ? dueLabel(date, now) : t("No date")}</span>
          {date.repeat && <Repeat size={12} />}
        </button>
      </DatePicker>
      {(lists.length > 0 || listId !== null) && (
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger type="button" aria-label={label} className={cn("flex h-11 min-w-11 items-center gap-1.5 rounded-lg text-ink-2 hover:bg-hover", compact && !listId ? "w-11 justify-center" : "flex-1 px-2", compact && listId && "min-w-[72px] max-[375px]:px-1")}>
            {list ? <span className={compact ? "max-[375px]:hidden" : undefined}><ListIcon list={list} /></span> : <Tag size={compact ? 19 : 15} className="shrink-0" />}
            <span className={cn("truncate", compact && !listId && "hidden", listId && !list && loaded && "text-danger")}>{label}</span>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content collisionPadding={8} onCloseAutoFocus={(e) => e.preventDefault()} className={cn(menuContentClass, "max-h-[min(50dvh,var(--radix-dropdown-menu-content-available-height))] w-[220px] overflow-y-auto")}>
              <ListChoices current={listId} onPick={(id) => pick({ listId: id })} Item={DropdownMenu.Item} />
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
      <PriorityMenu value={priority} onChange={(value) => pick({ priority: value })}>
        <button type="button" aria-label={priorityLabel(priority)} title={priorityLabel(priority)} className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-hover", compact ? "order-[-1]" : "ml-auto")}>
          <PriorityFlag priority={priority} size={compact ? 19 : 17} />
        </button>
      </PriorityMenu>
    </>
  );
}

function Section({ section, mobile }: { section: TaskSection; mobile?: boolean }) {
  const view = useTasks((s) => s.view);
  const folded = useTasks((s) => isFolded(s.folded, view, section));
  const setFolded = useTasks((s) => s.setFolded);
  const reorder = useTasks((s) => canReorder(s.sorts, view, section));
  const sort = useTasks((s) => sortOf(s.sorts, view));
  const dragId = useTaskDrag((s) => s.id);
  const over = useTaskDrag((s) => (s.over?.section === section.key ? s.over : null));
  const dragged = useTasks((s) => (dragId ? s.tasks.find((x) => x.id === dragId) : undefined));
  const accepts = !!dragged && acceptsDrop(reorder, section, dragged);
  // The line shows where it will really land: sorted by date, a task stays among those of its day and priority.
  const lineAt = over && accepts && reorder ? (dropPlace(section.tasks, droppedInto(section, dragged), sort, over.before)?.before ?? over.before) : undefined;

  const onDragOver = useCallback((e: DragEvent, before: string | null) => {
    if (!accepts || !isTaskDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const was = useTaskDrag.getState().over;
    if (was?.section !== section.key || was.before !== before) useTaskDrag.setState({ over: { section: section.key, before } });
  }, [accepts, section.key]);
  const onDrop = (e: DragEvent) => {
    const { id, over: target } = useTaskDrag.getState();
    useTaskDrag.setState({ id: null, over: null });
    if (!id || !accepts || !isTaskDrag(e)) return;
    e.preventDefault();
    useTasks.getState().place(id, section, target?.section === section.key ? target.before : null);
  };

  return (
    <section
      data-section={section.key}
      onDragOver={(e) => onDragOver(e, useTaskDrag.getState().over?.section === section.key ? (useTaskDrag.getState().over?.before ?? null) : null)}
      onDrop={onDrop}
      className={cn("relative mb-1 rounded-[12px] transition-colors", over && accepts && !reorder && "bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--accent)]")}
    >
      {section.title && (
        <button
          data-section-title
          onClick={() => setFolded(`${view}:${section.key}`, !folded)}
          onDragOver={(e) => onDragOver(e, section.tasks[0]?.id ?? null)}
          aria-expanded={!folded}
          className="flex h-9 pointer-coarse:h-11 w-full items-center gap-1.5 rounded-[10px] px-2 text-left text-[13px] font-semibold text-ink"
        >
          <ChevronDown size={14} className={cn("shrink-0 text-ink-3 transition-transform", folded && "-rotate-90")} />
          <span className="truncate">{section.title}</span>
          {section.hint && <span className="shrink-0 font-normal text-ink-3">{section.hint}</span>}
          <span className="shrink-0 text-[12px] font-normal text-ink-3 tabular-nums">{section.tasks.length}</span>
        </button>
      )}
      {!folded &&
        section.tasks.map((task, i) => (
          <TaskRow
            key={task.id}
            task={task}
            mobile={mobile}
            line={lineAt === task.id}
            nextId={section.tasks[i + 1]?.id ?? null}
            onDragOver={onDragOver}
          />
        ))}
      {!folded && lineAt === null && section.tasks.length > 0 && <span className="pointer-events-none absolute right-3 bottom-0 left-9 h-[2px] rounded-full bg-accent" />}
    </section>
  );
}

/* ------------------------------------ Row ----------------------------------- */

/** How long a finger rests on a task to pick it (as on a conversation). */
const LONG_PRESS_MS = 420;

/** A finger holds a task down (a long press): the list doesn't scroll under it. */
let holding = false;

/**
 * On a phone a long press picks the task; while any is picked, a tap picks or drops one more.
 * A task that can move is held instead: let go and it's picked, move the finger and the task goes with it.
 */
function useLongPress(id: string, enabled: boolean, movable: boolean) {
  const press = useRef<{ x: number; y: number; pointer: number; row: HTMLElement; held: boolean; timer: ReturnType<typeof setTimeout> } | null>(null);
  const firedRef = useRef(false);
  const [held, setHeld] = useState(false);
  const pick = () => {
    const { checked, toggleChecked } = useTasks.getState();
    if (!checked.includes(id)) toggleChecked(id);
  };
  const cancel = () => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    clearTimeout(p.timer);
    if (p.held) {
      holding = false;
      setHeld(false);
    }
  };
  useEffect(() => cancel, []);
  if (!enabled) return { firedRef, held };
  return {
    firedRef,
    held,
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType === "mouse") return;
        firedRef.current = false;
        cancel();
        const p = {
          x: e.clientX,
          y: e.clientY,
          pointer: e.pointerId,
          row: e.currentTarget,
          held: false,
          timer: setTimeout(() => {
            firedRef.current = true;
            haptic("tick");
            if (!movable) {
              press.current = null;
              return pick();
            }
            p.held = true;
            holding = true;
            setHeld(true);
          }, LONG_PRESS_MS),
        };
        press.current = p;
      },
      onPointerMove: (e: PointerEvent) => {
        const p = press.current;
        if (!p) return;
        const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
        // Moving before the press is long enough is a scroll.
        if (!p.held) return void (far > 8 && cancel());
        if (far < 6) return;
        press.current = null;
        setHeld(false);
        dragByTouch(id, p.row, p.pointer, p.y, e.clientX, e.clientY);
      },
      onPointerUp: () => {
        if (press.current?.held) pick();
        cancel();
      },
      onPointerCancel: cancel,
      onContextMenu: (e: MouseEvent) => e.preventDefault(),
    },
  };
}

/** How close to the list's top or bottom edge a dragged task scrolls it. */
const SCROLL_EDGE = 64;

/**
 * A task moved by a finger: a copy of it follows the finger, the line shows where it will land,
 * the list scrolls near its edges, and letting go puts it there, as a drag with the mouse does.
 */
function dragByTouch(id: string, row: HTMLElement, pointer: number, startY: number, x0: number, y0: number) {
  const scroller = row.closest<HTMLElement>("[data-task-scroller]");
  const rect = row.getBoundingClientRect();
  const ghost = row.cloneNode(true) as HTMLElement;
  ghost.removeAttribute("data-task");
  ghost.setAttribute("aria-hidden", "true");
  Object.assign(ghost.style, {
    position: "fixed",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: "0",
    zIndex: "60",
    pointerEvents: "none",
    background: "var(--solid)",
    boxShadow: "var(--shadow-panel)",
  });
  document.body.appendChild(ghost);
  holding = true;
  useTaskDrag.setState({ id, over: null });
  let x = x0;
  let y = y0;
  let frame = 0;

  const aim = () => {
    const el = document.elementFromPoint(x, y);
    const sectionEl = el?.closest<HTMLElement>("[data-section]");
    if (!el || !sectionEl) {
      // Between two sections the last place stands; off the list there's none.
      if (!scroller?.contains(el)) useTaskDrag.setState({ over: null });
      return;
    }
    const key = sectionEl.dataset.section!;
    const rows = [...sectionEl.querySelectorAll<HTMLElement>("[data-task]")];
    const rowEl = el.closest<HTMLElement>("[data-task]");
    const was = useTaskDrag.getState().over;
    let before: string | null;
    if (rowEl) {
      const r = rowEl.getBoundingClientRect();
      before = y < r.top + r.height / 2 ? rowEl.dataset.task! : (rows[rows.indexOf(rowEl) + 1]?.dataset.task ?? null);
    } else if (el.closest("[data-section-title]")) before = rows[0]?.dataset.task ?? null;
    else before = was?.section === key ? was.before : null;
    if (was?.section !== key || was.before !== before) useTaskDrag.setState({ over: { section: key, before } });
  };

  const scroll = () => {
    frame = 0;
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    const by = y < box.top + SCROLL_EDGE ? y - box.top - SCROLL_EDGE : y > box.bottom - SCROLL_EDGE ? y - box.bottom + SCROLL_EDGE : 0;
    if (!by) return;
    const was = scroller.scrollTop;
    scroller.scrollTop += Math.max(-16, Math.min(16, by / 4));
    if (scroller.scrollTop === was) return;
    aim();
    frame = requestAnimationFrame(scroll);
  };

  const move = (e: globalThis.PointerEvent) => {
    if (e.pointerId !== pointer) return;
    x = e.clientX;
    y = e.clientY;
    ghost.style.top = `${rect.top + y - startY}px`;
    aim();
    if (!frame) frame = requestAnimationFrame(scroll);
  };

  const end = (e: globalThis.PointerEvent) => {
    if (e.pointerId !== pointer) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    cancelAnimationFrame(frame);
    ghost.remove();
    holding = false;
    const { over } = useTaskDrag.getState();
    useTaskDrag.setState({ id: null, over: null });
    if (e.type !== "pointerup" || !over) return;
    const s = useTasks.getState();
    const task = s.tasks.find((t) => t.id === id);
    const section = sectionsOf(s.tasks, s.view, sortOf(s.sorts, s.view), new Date()).find((x) => x.key === over.section);
    if (!task || !section || !acceptsDrop(canReorder(s.sorts, s.view, section), section, task)) return;
    s.place(id, section, over.before);
    haptic("soft");
  };

  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  ghost.style.top = `${rect.top + y - startY}px`;
  aim();
}

const TaskRow = memo(function TaskRow({ task, mobile, line, nextId, onDragOver }: {
  task: Task;
  mobile?: boolean;
  line: boolean;
  nextId: string | null;
  onDragOver: (e: DragEvent, before: string | null) => void;
}) {
  const now = new Date(useNow());
  const view = useTasks((s) => s.view);
  const selected = useTasks((s) => s.selectedId === task.id);
  const picking = useTasks((s) => !!mobile && s.checked.length > 0);
  const checked = useTasks((s) => s.checked.includes(task.id));
  const { select, complete, update, updateMany, toggleChecked, check, setChecked } = useTasks.getState();
  const trashed = task.deletedAt !== null;
  const { firedRef, held, handlers: pressHandlers } = useLongPress(task.id, !!mobile, !trashed && view !== "completed");
  const dragging = useTaskDrag((s) => s.id === task.id);
  const done = task.completedAt !== null;
  const overdue = isOverdue(task, now);
  const today = task.due === dayFrom(now, 0);
  const label = dueLabel(task, now);
  const editable = !mobile && !trashed;
  /** Where the caret goes in the title being rewritten here, or null when it isn't. */
  const [editing, setEditing] = useState<number | null>(null);
  const draggable = !mobile && !trashed && editing === null;
  // Its category, in a column at the row's end (so the marks line up, whatever the title's length). Not while
  // the filter shows one category alone: they'd all say the same. Rows without one keep the column empty.
  const marks = useTasks((s) => s.lists.length > 0 && s.filter.length !== 1);
  const list = useTasks((s) => (task.listId ? (s.lists.find((l) => l.id === task.listId) ?? null) : null));

  const row = (
    <div
      data-task={task.id}
      {...pressHandlers}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData(TASK_DRAG, task.id);
        e.dataTransfer.effectAllowed = "move";
        const group = pickedWith(task.id);
        if (group.length > 1) {
          // Several picked go together (onto a category or a view in the sidebar): a small pill says how many.
          const ghost = document.createElement("div");
          ghost.className = "drag-ghost";
          ghost.textContent = tn(group.length, "{n} task", "{n} tasks");
          document.body.append(ghost);
          e.dataTransfer.setDragImage(ghost, 16, 16);
          setTimeout(() => ghost.remove(), 0);
        } else select(task.id);
        useTaskDrag.setState({ id: task.id, over: null });
      }}
      onDragEnd={() => useTaskDrag.setState({ id: null, over: null })}
      onDragOver={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onDragOver(e, e.clientY < r.top + r.height / 2 ? task.id : nextId);
      }}
      onClick={(e) => {
        // The click that ends a long press isn't a tap.
        if (firedRef.current) return void (firedRef.current = false);
        if (picking) return toggleChecked(task.id);
        // On a computer, as in the mail: Shift picks a range, ⌘/Ctrl one more, a plain click opens the task alone.
        if (!mobile && e.shiftKey) return check(task.id, "range", shownIds());
        if (!mobile && (e.metaKey || e.ctrlKey)) return check(task.id, "toggle", shownIds());
        if (useTasks.getState().checked.length) setChecked([]);
        select(task.id);
      }}
      // Shift-click picks tasks; it shouldn't also select the text between them.
      onMouseDown={(e) => !mobile && e.shiftKey && e.preventDefault()}
      className={cn(
        "group/task relative flex cursor-default items-center gap-3 rounded-[10px] pr-3 pl-3 transition-[background-color,scale,box-shadow]",
        mobile ? "min-h-[52px] [-webkit-touch-callout:none] select-none" : "h-11",
        selected || checked ? "bg-selected" : "hover:bg-hover",
        // Held by a finger: lifted off the list, ready to move.
        held && "z-10 scale-[1.02] bg-solid shadow-[var(--shadow-panel)]",
        dragging && "opacity-40",
      )}
    >
      {line && <span className="pointer-events-none absolute -top-px right-3 left-9 h-[2px] rounded-full bg-accent" />}
      {draggable && view !== "completed" && (
        <GripVertical size={13} className="absolute top-1/2 -left-2.5 -translate-y-1/2 cursor-grab text-ink-3 opacity-0 transition-opacity group-hover/task:opacity-100" />
      )}
      {picking ? (
        <span
          aria-hidden
          className={cn("flex size-[19px] shrink-0 items-center justify-center rounded-full transition-colors", checked ? "bg-accent text-on-accent" : "shadow-[inset_0_0_0_1.5px_var(--ink-3)]")}
        >
          {checked && <Check size={12} strokeWidth={3.2} />}
        </span>
      ) : (
        <TaskCheck task={task} disabled={trashed} onToggle={() => complete(task.id, !done)} />
      )}
      <div className={cn("flex min-w-0 flex-1 items-center gap-2 self-stretch border-b border-line transition-colors group-hover/task:border-transparent", (selected || checked) && "border-transparent")}>
        {editing !== null ? (
          <TitleInput task={task} caret={editing} onDone={() => setEditing(null)} />
        ) : (
          <span role="button" tabIndex={0} aria-pressed={picking ? checked : selected || checked}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.currentTarget.click();
              }
            }}
            className={cn("min-w-0 flex-1 text-[14px]", mobile ? "line-clamp-2 py-0.5 leading-[18px] wrap-anywhere" : "truncate", done || trashed ? "text-ink-3" : "text-ink", done && "line-through decoration-ink-3/60", !task.title && "text-ink-3 italic")}>
            <span
              // On the computer a click on the words rewrites them right here; the task opens alongside as with any click.
              onClick={editable ? (e) => !e.shiftKey && !e.metaKey && !e.ctrlKey && setEditing(caretAt(e)) : undefined}
              className={cn(editable && "cursor-text")}
            >
              {task.title || t("(No title)")}
            </span>
          </span>
        )}
        {task.notes && <AlignLeft size={13} aria-label={t("Has a description")} className="shrink-0 text-ink-3" />}
        {task.repeat && task.due && !done && <Repeat size={12} aria-label={t("Repeats")} className="shrink-0 text-ink-3" />}
        {(label || (mobile && !done && !trashed && !picking)) &&
          (done || trashed || picking ? (
            <span className={cn("shrink-0 text-[12px] whitespace-nowrap tabular-nums", done || trashed ? "text-ink-3" : overdue ? "text-danger" : today ? "text-accent-text" : "text-ink-3")}>{label}</span>
          ) : (
            // The day changes right here, without opening the task. The picker is portalled, but its clicks
            // still bubble through React to the row, which would open the task: they stop at this span.
            <span className="flex shrink-0 self-stretch" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
              <DatePicker
                align="end"
                value={{ due: task.due, time: task.time, repeat: task.repeat }}
                onChange={(v) => mobile ? updateMany([task.id], v) : update(task.id, v)}
              >
                <button
                  aria-label={label ? t("Change the date: {date}", { date: label }) : t("Set a date for {title}", { title: task.title })}
                  className={cn(
                    "-mr-1.5 flex items-center self-center rounded-[7px] px-1.5 text-[12px] whitespace-nowrap tabular-nums transition-colors hover:bg-ink/[0.06] data-[state=open]:bg-ink/[0.06]",
                    mobile ? "h-11 min-w-11 justify-center" : "h-7",
                    overdue ? "text-danger" : today ? "text-accent-text" : "text-ink-3",
                  )}
                >
                  {label || <CalendarDays size={16} />}
                </button>
              </DatePicker>
            </span>
          ))}
        {marks && (
          <span title={list?.name} aria-label={list ? t("In {list}", { list: list.name }) : undefined} className={cn("flex w-4 shrink-0 justify-center", label && "ml-1", (done || trashed) && "opacity-50")}>
            {list && <ListIcon list={list} size={14} />}
          </span>
        )}
      </div>
    </div>
  );
  // A phone has the long press and the swipes instead: a right-click menu would open there too, small and in the way.
  return mobile ? (
    <SwipeTask task={task} enabled={!picking && editing === null}>
      {row}
    </SwipeTask>
  ) : (
    <TaskContextMenu task={task}>{row}</TaskContextMenu>
  );
});

/** How far a task is swiped before letting go does its action (as far as a conversation). */
const SWIPE_AT = 88;

interface SwipeAction {
  label: string;
  icon: LucideIcon;
  tone: string;
  run: () => void;
  /** The task leaves the list: it slides out before the action. */
  leaves?: boolean;
}

/**
 * On a phone a task swipes like a conversation: to the right it's done (or not done again, or back
 * from Trash), to the left it goes to Trash. Touch events, so a long press that's holding the task
 * to move it, or a swipe in from the screen's edge to open the drawer, aren't taken for a swipe.
 */
function SwipeTask({ task, enabled, children }: { task: Task; enabled: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const trashed = task.deletedAt !== null;
  const done = task.completedAt !== null;
  const { complete, remove, restore } = useTasks.getState();
  const right: SwipeAction = trashed
    ? { label: t("Restore"), icon: ArchiveRestore, tone: "bg-accent text-on-accent", run: () => restore(task.id), leaves: true }
    : { label: done ? t("Not done") : t("Done"), icon: done ? Undo2 : Check, tone: "bg-success text-white", run: () => complete(task.id, !done) };
  const left: SwipeAction | null = trashed ? null : { label: t("Delete"), icon: Trash2, tone: "bg-danger text-white", run: () => remove(task.id), leaves: true };
  const actions = useRef({ right, left, enabled });
  useEffect(() => {
    actions.current = { right, left, enabled };
  });

  const rightOpacity = useTransform(x, [12, 64], [0, 1]);
  const leftOpacity = useTransform(x, [-64, -12], [1, 0]);
  // Past the threshold the action is armed, and the phone taps.
  const armed = useRef<"left" | "right" | null>(null);
  useMotionValueEvent(x, "change", (v) => {
    const side = v >= SWIPE_AT ? "right" : v <= -SWIPE_AT && actions.current.left ? "left" : null;
    if (side === armed.current) return;
    armed.current = side;
    if (side) haptic("tick");
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let touch: { x: number; y: number; decided: boolean | null } | null = null;
    const start = (e: TouchEvent) => {
      if (touch?.decided) x.jump(0);
      const f = e.touches.length === 1 ? e.touches[0] : null;
      touch = f && actions.current.enabled && f.clientX > EDGE ? { x: f.clientX, y: f.clientY, decided: null } : null;
    };
    const move = (e: TouchEvent) => {
      const f = e.touches[0];
      if (!touch || touch.decided === false || !f) return;
      const dx = f.clientX - touch.x;
      const dy = f.clientY - touch.y;
      if (touch.decided === null) {
        if (Math.hypot(dx, dy) < 10) return;
        // Held to be moved, a task follows the finger up and down instead.
        touch.decided = !holding && Math.abs(dx) > Math.abs(dy) * 1.2;
        if (!touch.decided) return;
        x.stop();
      }
      if (e.cancelable) e.preventDefault();
      const along = dx - Math.sign(dx) * 10;
      x.set(along < 0 && !actions.current.left ? along * 0.15 : along);
    };
    const end = (e: TouchEvent) => {
      const was = touch;
      touch = null;
      if (!was?.decided) return;
      if (e.type === "touchcancel" || !actions.current.enabled || holding) return x.jump(0);
      const v = x.get();
      const action = v >= SWIPE_AT ? actions.current.right : v <= -SWIPE_AT ? actions.current.left : null;
      if (!action) return void animate(x, 0, { type: "spring", stiffness: 620, damping: 42 });
      if (!action.leaves) {
        haptic("soft");
        action.run();
        return void animate(x, 0, { type: "spring", stiffness: 620, damping: 42 });
      }
      const out = v < 0 ? -el.offsetWidth : el.offsetWidth;
      void animate(x, out, { duration: 0.18, ease: [0.25, 0.6, 0.4, 1] }).then(() => {
        action.run();
        // Still here a moment later (Undo, or it didn't go): back in place.
        setTimeout(() => x.jump(0), 400);
      });
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end, { passive: true });
    el.addEventListener("touchcancel", end, { passive: true });
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [x]);

  return (
    <div ref={ref} className="relative">
      <div aria-hidden className="absolute inset-0 flex overflow-hidden rounded-[10px]">
        <motion.div style={{ opacity: rightOpacity }} className={cn("flex flex-1 items-center pl-5", right.tone)}>
          <span className="flex flex-col items-center gap-0.5 text-[11px] font-medium">
            <right.icon size={19} />
            {right.label}
          </span>
        </motion.div>
        {left && (
          <motion.div style={{ opacity: leftOpacity }} className={cn("flex flex-1 items-center justify-end pr-5", left.tone)}>
            <span className="flex flex-col items-center gap-0.5 text-[11px] font-medium">
              <left.icon size={19} />
              {left.label}
            </span>
          </motion.div>
        )}
      </div>
      <motion.div style={{ x }} className="relative rounded-[10px] bg-solid">
        {children}
      </motion.div>
    </div>
  );
}

/** How far into the clicked words the click landed, so the caret goes there. */
function caretAt(e: MouseEvent<HTMLElement>) {
  const el = e.currentTarget;
  const end = el.textContent?.length ?? 0;
  const doc = document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null };
  const pos = document.caretPositionFromPoint?.(e.clientX, e.clientY);
  if (pos && el.contains(pos.offsetNode)) return pos.offset;
  const range = doc.caretRangeFromPoint?.(e.clientX, e.clientY);
  if (range && el.contains(range.startContainer)) return range.startOffset;
  return end;
}

/** A task's title rewritten in its row: Enter or a click away saves it, Escape leaves it as it was. */
function TitleInput({ task, caret, onDone }: { task: Task; caret: number; onDone: () => void }) {
  const [value, setValue] = useState(task.title);
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);

  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const at = task.title ? Math.min(caret, task.title.length) : 0;
    el.setSelectionRange(at, at);
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (save: boolean) => {
    if (finished.current) return;
    finished.current = true;
    const title = value.replace(/\s+/g, " ").trim();
    // An emptied line puts back what was there: a task isn't left without a name by a slip.
    if (save && title && title !== task.title) useTasks.getState().update(task.id, { title });
    onDone();
  };

  return (
    <input
      ref={input}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          finish(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          finish(false);
        }
      }}
      // The row's own clicks would open the task again; a right click gets the usual copy and paste.
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      enterKeyHint="done"
      maxLength={TASK_TITLE_LIMIT}
      aria-label={t("Title")}
      className={cn("h-7 min-w-0 flex-1 bg-transparent text-[14px] outline-none", task.completedAt !== null ? "text-ink-3 line-through decoration-ink-3/60" : "text-ink")}
    />
  );
}

/* -------------------------------- Right click -------------------------------- */

const iconItem = "flex h-9 flex-1 cursor-pointer items-center justify-center rounded-lg text-ink-2 outline-none data-[highlighted]:bg-accent data-[highlighted]:text-on-accent";

/** A task's quick changes on a right click: its day, its priority, Trash. On a task that's one of several picked, they change all of them. */
function TaskContextMenu({ task, children }: { task: Task; children: ReactNode }) {
  const { update, complete, remove, restore, updateMany, completeMany, removeMany, setChecked } = useTasks.getState();
  const lists = useTasks((s) => s.lists);
  const group = useTasks((s) => (s.checked.length > 1 && s.checked.includes(task.id) ? s.checked : null));
  const allDone = useTasks((s) => !!group && group.every((id) => s.tasks.find((x) => x.id === id)?.completedAt != null));
  const now = new Date();
  const trashed = task.deletedAt !== null;
  // What each choice does: to this task, or to every picked task (and then the picking is over, when they leave the view).
  const many = (patch: BulkPatch) => {
    updateMany(group!, patch);
    keepShown();
  };
  const setDue = (due: string | null) => (group ? many({ due, ...(due ? {} : { time: null, repeat: null }) }) : update(task.id, { due }));
  const setPriority = (priority: Priority) => (group ? many({ priority }) : update(task.id, { priority }));
  const setList = (listId: string | null) => (group ? many({ listId }) : update(task.id, { listId }));
  const done = () => {
    if (!group) return complete(task.id, task.completedAt === null);
    completeMany(group, !allDone);
    setChecked([]);
  };
  const toTrash = () => {
    if (!group) return remove(task.id);
    removeMany(group);
    setChecked([]);
  };
  const back = () => {
    (group ?? [task.id]).forEach(restore);
    if (group) setChecked([]);
  };
  const forGood = () => {
    confirmTaskDeletion(group ?? [task.id]);
  };
  const days: { label: string; icon: ReactNode; due: string | null }[] = [
    { label: t("Today"), icon: <Sun size={17} />, due: dayFrom(now, 0) },
    { label: t("Tomorrow"), icon: <Sunrise size={17} />, due: dayFrom(now, 1) },
    { label: t("Next week"), icon: <CalendarDays size={17} />, due: dayFrom(now, 7) },
    { label: t("No date"), icon: <X size={17} />, due: null },
  ];
  return (
    <ContextMenu.Root modal={false}>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content collisionPadding={8} className={cn(menuContentClass, "w-[220px]")}>
          {trashed ? (
            <>
              {group && <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-ink-3">{tn(group.length, "{n} task", "{n} tasks")}</div>}
              <ContextMenu.Item className={menuItemClass} onSelect={back}>
                <ArchiveRestore size={14} /> {t("Restore")}
              </ContextMenu.Item>
              <ContextMenu.Item className={menuItemClass} onSelect={forGood}>
                <Trash2 size={14} /> {t("Delete forever")}
              </ContextMenu.Item>
            </>
          ) : (
            <>
              {group && <div className="px-2.5 pt-1.5 pb-0.5 text-[12px] font-semibold text-ink">{tn(group.length, "{n} task", "{n} tasks")}</div>}
              <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-medium text-ink-3">{t("Date")}</div>
              <div className="flex gap-0.5">
                {days.map((d) => (
                  <ContextMenu.Item key={d.label} aria-label={d.label} title={d.label} className={iconItem} onSelect={() => setDue(d.due)}>
                    {d.icon}
                  </ContextMenu.Item>
                ))}
              </div>
              <div className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-ink-3">{t("Priority")}</div>
              <div className="flex gap-0.5">
                {PRIORITIES.map((p) => (
                  <ContextMenu.Item key={p} aria-label={priorityLabel(p)} title={priorityLabel(p)} className={cn(iconItem, "group relative")} onSelect={() => setPriority(p)}>
                    <span className="group-data-[highlighted]:[&_.task-flag]:[--c:var(--on-accent)]">
                      <PriorityFlag priority={p} size={16} />
                    </span>
                    {!group && task.priority === p && <span className="absolute bottom-1 size-1 rounded-full bg-current" />}
                  </ContextMenu.Item>
                ))}
              </div>
              <ContextMenu.Separator className="my-1 h-px bg-line" />
              {lists.some((l) => l.kind === "list") && (
                <ContextMenu.Sub>
                  <ContextMenu.SubTrigger className={subTriggerClass}>
                    <Tag size={14} /> <span className="flex-1">{t("Move to category")}</span>
                    <ChevronRight size={14} />
                  </ContextMenu.SubTrigger>
                  <ContextMenu.Portal>
                    <ContextMenu.SubContent sideOffset={4} collisionPadding={8} className={cn(menuContentClass, "max-h-[60vh] w-[220px] overflow-y-auto")}>
                      <ListChoices current={group ? undefined : task.listId} onPick={setList} Item={ContextMenu.Item} />
                    </ContextMenu.SubContent>
                  </ContextMenu.Portal>
                </ContextMenu.Sub>
              )}
              <ContextMenu.Item className={menuItemClass} onSelect={done}>
                <Check size={14} /> {(group ? !allDone : task.completedAt === null) ? t("Mark as done") : t("Mark as not done")}
              </ContextMenu.Item>
              <ContextMenu.Item className={menuItemClass} onSelect={toTrash}>
                <Trash2 size={14} /> {t("Delete")}
              </ContextMenu.Item>
            </>
          )}
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

/** No category, and every category: where a task can go. */
export function ListChoices({
  current,
  onPick,
  Item,
}: {
  /** The task's category; left out for several tasks, when none is ticked. */
  current?: string | null;
  onPick: (listId: string | null) => void;
  /** The menu's own item (a right-click menu's or a dropdown's). */
  Item: React.ComponentType<{ className?: string; onSelect?: () => void; children?: ReactNode }>;
}) {
  // categoriesOf makes a new array: the store gives the lists, and the order is worked out here, or every read
  // would look like a change and the menu would render without end.
  const lists = useTasks((s) => s.lists);
  const categories = useMemo(() => categoriesOf(lists), [lists]);
  const row =(l: { id: string | null; name: string; emoji: string | null; image: string | null }) => (
    <Item key={l.id ?? "none"} className={cn(menuItemClass, "pointer-coarse:h-11")} onSelect={() => onPick(l.id)}>
      <span className="inline-flex w-4 justify-center">{l.id === null ? <CircleSlash size={14} /> : <ListIcon list={l} size={14} />}</span>
      <span className="min-w-0 flex-1 truncate">{l.name}</span>
      {current !== undefined && current === l.id && <Check size={14} />}
    </Item>
  );
  return (
    <>
      {categories.map((l) => row(l))}
      {row({ id: null, name: t("No category"), emoji: null, image: null })}
    </>
  );
}
