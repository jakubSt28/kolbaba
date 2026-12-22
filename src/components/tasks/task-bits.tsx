"use client";

import { Check, ChevronLeft, ChevronRight, Circle, Clock, Flag, Moon, Repeat, Sun, Sunrise, Tag, X } from "lucide-react";
import { Dialog, DropdownMenu, Popover } from "radix-ui";
import { useState, type ReactNode } from "react";
import { useBackButton } from "@/lib/back-button";
import { addMonths, dayKey, formatMonth, monthGrid, parseDay, sameDay, startOfMonth, weekdayShort } from "@/lib/calendar/dates";
import { useTasks } from "@/lib/tasks/store";
import { confirmAction } from "../confirm";
import { intlLocale, t, tn } from "@/lib/i18n";
import { dayFrom, priorityLabel, suggestTaskTime } from "@/lib/tasks/logic";
import { repeatChoices, ruleLabel } from "@/lib/tasks/repeat";
import { PRIORITIES, type Priority, type Task, type TaskList } from "@/lib/tasks/types";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { menuContentClass, menuItemClass, Tooltip } from "../ui";

/** Permanent deletion always confirms the exact selection, including in a filtered view. */
export function confirmTaskDeletion(ids: string[]) {
  confirmAction({
    title: t("Delete forever"),
    message: tn(ids.length, "Permanently delete {n} task?", "Permanently delete {n} tasks?"),
    confirmLabel: t("Delete forever"),
    onConfirm: () => useTasks.getState().deleteTrashed(ids),
  });
}

/** Keep an interrupted edit reachable in the list and while its editor is open. */
export function TextSaveStatus({ id, detail = false }: { id: string; detail?: boolean }) {
  const edit = useTasks((s) => s.textEdits[id]);
  const available = useTasks((s) => s.tasks.some((task) => task.id === id));
  const { retryText, discardText, copyText, select } = useTasks.getState();
  if (!edit || edit.status === "saving") return null;
  const title = edit.changes.title || edit.base.title || t("(No title)");
  const conflict = edit.status === "conflict";
  return (
    <div className="mx-1 mb-1 flex shrink-0 items-center gap-1 rounded-xl bg-hover pl-2.5 pr-1 text-[13px]" role="status">
      <div className="min-w-0 flex-1 py-1.5">
        {!detail && <button disabled={!available} className="block w-full truncate text-left font-medium" onClick={() => select(id)}>{title}</button>}
        <span className="text-danger">{conflict ? t("The saved text has changed.") : t("Text not saved")}</span>
      </div>
      <button className="min-h-11 shrink-0 px-1.5 font-semibold" onClick={() => conflict ? copyText(id) : retryText(id)}>
        {conflict ? t("Save as new task") : t("Try again")}
      </button>
      <button aria-label={t("Discard")} className="flex size-11 shrink-0 items-center justify-center" onClick={() =>
        confirmAction({ title: t("Discard unsaved text?"), message: title, confirmLabel: t("Discard"), onConfirm: () => discardText(id) })
      }><X size={16} /></button>
    </div>
  );
}

/* -------------------------------- List icon ------------------------------- */

/**
 * A category's own picture, its emoji, or else its first letter in a small tile, so it can still be
 * told apart from the others next to a task. `size` is the icon's box in px.
 */
export function ListIcon({ list, size = 15 }: { list: Pick<TaskList, "emoji" | "image" | "name">; size?: number }) {
  if (list.image) {
    // eslint-disable-next-line @next/next/no-img-element -- a data: URL of a few kB, nothing for next/image to do
    return <img src={list.image} alt="" draggable={false} className="shrink-0 rounded-[4px] object-cover" style={{ width: size + 1, height: size + 1 }} />;
  }
  if (list.emoji) return <span className="leading-none" style={{ fontSize: size - 1 }}>{list.emoji}</span>;
  const letter = [...list.name.trim()][0]?.toLocaleUpperCase() ?? "";
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-[4px] bg-ink/[0.09] leading-none font-semibold text-ink-2"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.62) }}
    >
      {letter || <Tag size={size - 5} strokeWidth={2.2} />}
    </span>
  );
}

/* -------------------------------- Tick box -------------------------------- */

/** The box a task is ticked off in, in its priority's colour (red, amber, blue, grey). */
/**
 * "New task" in the style of Lucide's CalendarPlus: the Tasks tab's ticked circle (CircleCheckBig) with a plus
 * where its lower right arc would be. Lucide has no such icon.
 */
export function TaskPlusIcon({ size = 24, strokeWidth = 2 }: { size?: number; strokeWidth?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M13.39 21.9A10 10 0 1 1 17 3.335" />
      <path d="m9 11 3 3L22 4" />
      <path d="M16 18h6" />
      <path d="M19 15v6" />
    </svg>
  );
}

export function TaskCheck({ task, onToggle, size = 17, disabled }: { task: Pick<Task, "priority" | "completedAt" | "title">; onToggle: () => void; size?: number; disabled?: boolean }) {
  const done = task.completedAt !== null;
  return (
    <button
      role="checkbox"
      aria-checked={done}
      aria-label={`${done ? t("Mark as not done") : t("Mark as done")} · ${task.title || t("(No title)")}`}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="press -m-1.5 flex shrink-0 items-center justify-center p-1.5 [--press-scale:0.85] disabled:pointer-events-none pointer-coarse:-m-3 pointer-coarse:p-3"
    >
      <span data-p={task.priority} data-on={done ? "" : undefined} className="task-check inline-flex items-center justify-center rounded-[5px] transition-colors" style={{ width: size, height: size }}>
        <Check size={size - 5} strokeWidth={3.2} />
      </span>
    </button>
  );
}

/* -------------------------------- Priority -------------------------------- */

/** A priority's flag: filled in its colour, an outline for none. */
export function PriorityFlag({ priority, size = 15 }: { priority: Priority; size?: number }) {
  return <Flag size={size} data-p={priority} className="task-flag shrink-0" strokeWidth={1.9} />;
}

export function PriorityMenu({ value, onChange, children, align = "end" }: { /** null: several tasks, none ticked. */ value: Priority | null; onChange: (p: Priority) => void; children: ReactNode; align?: "start" | "end" }) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={6} collisionPadding={8} onCloseAutoFocus={(e) => e.preventDefault()} className={cn(menuContentClass, "w-[200px]")}>
          {PRIORITIES.map((p) => (
            <DropdownMenu.Item key={p} className={cn(menuItemClass, "group pointer-coarse:h-11")} onSelect={() => onChange(p)}>
              <span className="group-data-[highlighted]:[&_.task-flag]:[--c:var(--on-accent)]">
                <PriorityFlag priority={p} />
              </span>
              <span className="flex-1">{priorityLabel(p)}</span>
              {value === p && <Check size={14} />}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/* ----------------------------------- Date ---------------------------------- */

export interface DueValue {
  due: string | null;
  time: string | null;
  /** How it repeats (an RRULE), on top of its day. */
  repeat: string | null;
}

/** "+7": next week, the way TickTick draws it. */
function NextWeekIcon() {
  return (
    <span className="relative inline-flex size-[19px] items-center justify-center rounded-[5px] border-[1.6px] border-current pt-[2px] text-[8.5px] leading-none font-bold tracking-[-0.04em]">
      <span className="absolute inset-x-0 top-[2.5px] h-[1.4px] bg-current" />
      +7
    </span>
  );
}

/**
 * The day (and a time) of a task, the way TickTick picks it: Today, Tomorrow, next week and next
 * month at the top, a month to pick from, a time, then Clear or OK.
 */
export function DatePicker({ value, onChange, children, align = "start" }: { value: DueValue; onChange: (v: DueValue) => void; children: ReactNode; align?: "start" | "center" | "end" }) {
  const [mode, setMode] = useState<"sheet" | "popup" | null>(null);
  const close = () => setMode(null);
  const finish = (v: DueValue | null) => {
    close();
    if (v) onChange(v);
  };
  return (
    <Popover.Root open={!!mode} onOpenChange={(open) => setMode(open ? (matchMedia("(max-width: 899px)").matches ? "sheet" : "popup") : null)}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      {mode === "sheet" ? (
        <DateSheet value={value} onDone={finish} />
      ) : (
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={6}
          collisionPadding={10}
          onCloseAutoFocus={(e) => e.preventDefault()}
          // The window itself takes the keyboard (Enter is OK), not Today: that would pop its tooltip up at once.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          tabIndex={-1}
          className="glass-strong z-50 max-h-[var(--radix-popover-content-available-height)] w-[292px] max-w-[calc(100vw-20px)] overflow-y-auto overscroll-contain outline-none origin-[var(--radix-popover-content-transform-origin)] rounded-2xl p-3 text-ink shadow-[var(--shadow-float)] data-[state=open]:animate-[menu-in_140ms_ease-out]"
        >
          {mode && <DatePanel value={value} onDone={finish} />}
        </Popover.Content>
      </Popover.Portal>
      )}
    </Popover.Root>
  );
}

export function DateSheet({ value, onDone, dayOnly }: { dayOnly?: boolean; value: DueValue; onDone: (v: DueValue | null) => void }) {
  useBackButton(true, () => onDone(null));
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onDone(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/25" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          className="keyboard-sheet fixed inset-x-0 bottom-0 z-50 bg-solid shadow-[var(--shadow-float)] mx-auto max-h-[92dvh] max-w-[440px] overflow-y-auto overscroll-contain rounded-t-[22px] p-3 pb-[max(12px,var(--safe-bottom))]"
        >
          <Dialog.Title className="sr-only">{t("Date")}</Dialog.Title>
          <DatePanel value={value} onDone={onDone} dayOnly={dayOnly} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DatePanel({ value, onDone, dayOnly }: { dayOnly?: boolean; value: DueValue; onDone: (v: DueValue | null) => void }) {
  const now = new Date(useNow());
  const [draft, setDraft] = useState<DueValue>(value);
  const [month, setMonth] = useState(() => startOfMonth(value.due ? parseDay(value.due) : now));
  const [timeOpen, setTimeOpen] = useState(!!value.time);
  const days = monthGrid(month);
  const timeLabel = (
    <>
      <Clock size={16} className="shrink-0 text-ink-3" />
      <span className="flex-1 text-[13.5px] text-ink-2">{t("Time")}</span>
    </>
  );
  const picked = draft.due ? parseDay(draft.due) : null;
  const quick: { label: string; icon: ReactNode; due: string }[] = [
    { label: t("Today"), icon: <Sun size={19} strokeWidth={1.8} />, due: dayFrom(now, 0) },
    { label: t("Tomorrow"), icon: <Sunrise size={19} strokeWidth={1.8} />, due: dayFrom(now, 1) },
    { label: t("Next week"), icon: <NextWeekIcon />, due: dayFrom(now, 7) },
    { label: t("Next month@@due"), icon: <Moon size={18} strokeWidth={1.8} />, due: dayKey(addMonths(now, 1)) },
  ];
  const pick = (due: string) => setDraft((d) => ({ ...d, due }));

  return (
    <div
      onKeyDown={(e) => {
        if (draft.due && e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          onDone(draft);
        }
      }}
    >
      <div className="mb-2 grid grid-cols-4 gap-1">
        {quick.map((q) => (
          <Tooltip key={q.label} label={q.label} side="top">
            <button
              aria-label={q.label}
              onClick={() => onDone({ ...draft, due: q.due })}
              className={cn("flex h-10 items-center justify-center max-[899px]:h-14 max-[899px]:flex-col max-[899px]:gap-1 rounded-[10px] text-ink-2 transition-colors hover:bg-hover hover:text-ink", draft.due === q.due && "text-accent-text")}
            >
              {q.icon}
              <span className="text-[11px] leading-tight min-[900px]:hidden">{q.label}</span>
            </button>
          </Tooltip>
        ))}
      </div>

      <div className="mb-1 flex items-center gap-0.5 pl-1.5">
        <span className="flex-1 text-[14px] font-semibold first-letter:uppercase">{formatMonth(month)}</span>
        <button onClick={() => setMonth(addMonths(month, -1))} aria-label={t("Previous month")} className="flex size-7 max-[899px]:size-10 items-center justify-center rounded-[8px] text-ink-3 transition-colors hover:bg-hover hover:text-ink">
          <ChevronLeft size={16} />
        </button>
        <Tooltip label={t("This month")} side="top">
          <button onClick={() => setMonth(startOfMonth(now))} aria-label={t("This month")} className="flex size-7 max-[899px]:size-10 items-center justify-center rounded-[8px] text-ink-3 transition-colors hover:bg-hover hover:text-ink">
            <Circle size={10} strokeWidth={2.4} />
          </button>
        </Tooltip>
        <button onClick={() => setMonth(addMonths(month, 1))} aria-label={t("Next month")} className="flex size-7 max-[899px]:size-10 items-center justify-center rounded-[8px] text-ink-3 transition-colors hover:bg-hover hover:text-ink">
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {days.slice(0, 7).map((d) => (
          <span key={d.getDay()} className="pb-1 text-[11px] font-medium text-ink-3">
            {weekdayShort(d).slice(0, 2)}
          </span>
        ))}
        {days.map((d) => {
          const key = dayKey(d);
          const selected = !!picked && sameDay(d, picked);
          const today = sameDay(d, now);
          return (
            <button
              key={key}
              aria-label={d.toLocaleDateString(intlLocale(), { dateStyle: "long" })}
              aria-pressed={selected}
              onClick={() => pick(key)}
              onDoubleClick={() => onDone({ ...draft, due: key })}
              className={cn(
                "mx-auto flex size-9 max-[899px]:size-[min(11vw,42px)] items-center justify-center rounded-full text-[13.5px] tabular-nums transition-colors",
                selected
                  ? "bg-accent font-semibold text-on-accent"
                  : today
                    ? "bg-accent-soft font-medium text-accent-text"
                    : d.getMonth() === month.getMonth()
                      ? "text-ink hover:bg-hover"
                      : "text-ink-3 hover:bg-hover",
              )}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>

      {dayOnly ? (
        <p className="mt-2 border-t border-line px-2 pt-2 text-[13px] text-ink-2">
          {t("Changing the day keeps each task’s time and repeat schedule. Clearing the date removes both.")}
        </p>
      ) : (
        <>
          <div className="mt-2 border-t border-line pt-2">
            {timeOpen || draft.time ? (
              <div className="flex h-9 items-center gap-2.5 px-1.5 pointer-coarse:h-11">
                {timeLabel}
                <input
                  type="time"
                  aria-label={t("Time")}
                  autoFocus={!value.time}
                  value={draft.time ?? ""}
                  onChange={(e) => {
                    const time = e.currentTarget.value || null;
                    setDraft((d) => ({ ...d, due: d.due ?? dayFrom(now, 0), time }));
                  }}
                  className="h-8 pointer-coarse:h-11 rounded-[8px] bg-hover px-2 text-[13.5px] max-[899px]:text-[16px] text-ink tabular-nums outline-none focus:shadow-[inset_0_0_0_1px_var(--accent)]"
                />
                <button
                  onClick={() => {
                    setTimeOpen(false);
                    setDraft((d) => ({ ...d, time: null }));
                  }}
                  aria-label={t("No time")}
                  className="flex size-7 max-[899px]:size-11 items-center justify-center rounded-[8px] text-ink-3 hover:bg-hover hover:text-ink"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                onClick={() => {
                  setTimeOpen(true);
                  setDraft((d) => ({ ...d, ...suggestTaskTime(now, d.due) }));
                }}
                aria-label={t("Add time")}
                className="flex h-9 w-full items-center gap-2.5 rounded-[10px] px-1.5 text-left text-[13px] text-accent-text transition-colors hover:bg-hover pointer-coarse:h-11"
              >
                {timeLabel}
                {t("Add")}
                <ChevronRight size={14} />
              </button>
            )}
          </div>

          <RepeatRow draft={draft} onChange={(repeat) => setDraft((d) => ({ ...d, due: d.due ?? dayFrom(now, 0), repeat }))} />
        </>
      )}

      <div className="sticky bottom-0 mt-2 grid grid-cols-2 gap-2 bg-solid sm:bg-transparent">
        <button
          onClick={() => onDone({ due: null, time: null, repeat: null })}
          className="press h-9 pointer-coarse:h-11 rounded-[10px] text-[13.5px] font-medium text-ink-2 shadow-[inset_0_0_0_1px_var(--line)] [--press-scale:0.97] hover:bg-hover hover:text-ink"
        >
          {t("Clear")}
        </button>
        <button
          disabled={!draft.due}
          onClick={() => onDone(draft)}
          className="press h-9 pointer-coarse:h-11 disabled:opacity-50 rounded-[10px] bg-accent text-[13.5px] font-medium text-on-accent [--press-scale:0.97] hover:bg-accent-hover"
        >
          {t("OK")}
        </button>
      </div>
    </div>
  );
}

/** "Repeat": the choices TickTick offers for the picked day (daily, weekly on its weekday, weekdays, monthly, yearly). */
function RepeatRow({ draft, onChange }: { draft: DueValue; onChange: (repeat: string | null) => void }) {
  const choices = repeatChoices(draft.due);
  const known = choices.some((c) => c.rule === draft.repeat);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className="flex h-9 pointer-coarse:h-11 w-full items-center gap-2.5 rounded-[10px] px-1.5 text-left outline-none transition-colors hover:bg-hover data-[state=open]:bg-hover">
        <Repeat size={16} className="shrink-0 text-ink-3" />
        <span className="flex-1 text-[13.5px] text-ink-2">{t("Repeat")}</span>
        <span className={cn("max-w-[150px] truncate text-[13px]", draft.repeat ? "text-accent-text" : "text-ink-3")}>{draft.repeat ? ruleLabel(draft.repeat, draft.due) : t("Doesn't repeat")}</span>
        <ChevronRight size={14} className="shrink-0 text-ink-3" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="right" align="start" sideOffset={8} collisionPadding={8} className={cn(menuContentClass, "z-[60] w-[230px]")}>
          {choices.map((c) => (
            <DropdownMenu.Item key={c.rule ?? "none"} className={menuItemClass} onSelect={() => onChange(c.rule)}>
              <span className="flex-1 truncate">{c.label}</span>
              {draft.repeat === c.rule && <Check size={14} />}
            </DropdownMenu.Item>
          ))}
          {draft.repeat && !known && (
            <DropdownMenu.Item className={menuItemClass} onSelect={() => onChange(draft.repeat)}>
              <span className="flex-1 truncate">{ruleLabel(draft.repeat, draft.due)}</span>
              <Check size={14} />
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
