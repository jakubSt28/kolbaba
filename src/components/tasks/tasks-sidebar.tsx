"use client";

import { ArrowDown, ArrowUp, CalendarRange, Check, CircleCheckBig, Ellipsis, Inbox, Pencil, Plus, Smile, Tag, Trash2, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { DropdownMenu } from "radix-ui";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { t } from "@/lib/i18n";
import { dayFrom, listCount, passesFilter, viewCount } from "@/lib/tasks/logic";
import { categoriesOf, pickedWith, useTasks, type BulkPatch } from "@/lib/tasks/store";
import type { TaskList, TaskPatch, TaskView } from "@/lib/tasks/types";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { confirmAction } from "../confirm";
import { menuContentClass, menuItemClass, spring, Tooltip } from "../ui";
import { openListIcon } from "./list-icon-picker";
import { ListIcon } from "./task-bits";
import { isTaskDrag, useTaskDrag, viewTitle } from "./task-list";

/** Today's date in a little calendar page, as TickTick draws Today. */
function TodayIcon({ day }: { day: number }) {
  return (
    <span className="relative inline-flex size-[16px] items-end justify-center rounded-[4px] border-[1.5px] border-current pb-[1px] text-[8.5px] leading-none font-bold tabular-nums">
      <span className="absolute inset-x-0 top-[2.5px] h-[1.3px] bg-current" />
      {day}
    </span>
  );
}

const ICONS: Partial<Record<TaskView, LucideIcon>> = { next7: CalendarRange, inbox: Inbox, completed: CircleCheckBig, trash: Trash2 };

/** What a task dragged onto a view takes on: Today gives it today, the Inbox takes it out of its list, Completed ticks it off, Trash deletes it. */
function dropPatch(view: TaskView): TaskPatch | null {
  if (view === "today") return { due: dayFrom(new Date(), 0) };
  if (view === "inbox") return { listId: null };
  if (view === "completed") return { completed: true };
  if (view === "trash") return { deleted: true };
  return null;
}

/** A category being named: a new one (no id) or one being renamed. */
type Naming = { id?: string } | null;

/**
 * The sidebar while the tasks are open: a new task, Today, the next 7 days and the Inbox, the
 * categories, then what's done and Trash. Categories are a filter over the view that's open: a click
 * picks one (it's marked with a tick, the others fade) or takes it off again; several can be picked.
 */
export function TasksSidebar({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const tasks = useTasks((s) => s.tasks);
  const lists = useTasks((s) => s.lists);
  const view = useTasks((s) => s.view);
  const filter = useTasks((s) => s.filter);
  const { setView, focusAdd, toggleFilter, clearFilter } = useTasks.getState();
  const now = new Date(useNow());
  const [naming, setNaming] = useState<Naming>(null);
  const categories = categoriesOf(lists);
  const filtering = filter.length > 0;
  const visible = filtering ? tasks.filter((x) => passesFilter(x, filter)) : tasks;

  const go = (v: TaskView) => {
    setView(v);
    onNavigate?.();
  };
  const row = (v: TaskView) => {
    const Icon = ICONS[v];
    return (
      <ViewRow
        key={v}
        drop={dropPatch(v)}
        dot={v === "today"}
        collapsed={collapsed}
        active={view === v}
        label={viewTitle(v)}
        count={v === "completed" || v === "trash" ? undefined : viewCount(visible, v, now)}
        icon={v === "today" ? <TodayIcon day={now.getDate()} /> : Icon && <Icon size={15} strokeWidth={1.9} />}
        onClick={() => go(v)}
      />
    );
  };
  const categoryRow = (list: TaskList) =>
    naming?.id === list.id ? (
      <NameInput
        key={list.id}
        initial={`${list.emoji ? `${list.emoji} ` : ""}${list.name}`}
        onDone={(name) => {
          setNaming(null);
          if (name) useTasks.getState().renameList(list.id, name);
        }}
      />
    ) : (
      <CategoryRow
        key={list.id}
        list={list}
        collapsed={collapsed}
        picked={filter.includes(list.id)}
        faded={filtering && !filter.includes(list.id)}
        count={listCount(tasks, list.id, view, now)}
        onRename={() => setNaming({ id: list.id })}
        onClick={() => {
          toggleFilter(list.id);
          onNavigate?.();
        }}
      />
    );

  return (
    <>
      <Tooltip label={t("New task")} shortcut="N" side="right">
        <button
          onClick={() => {
            // A new task goes where it's seen: the Inbox when nothing that adds is open.
            const v = useTasks.getState().view;
            if (v === "completed" || v === "trash") setView("inbox");
            focusAdd();
            onNavigate?.();
          }}
          aria-label={collapsed ? t("New task") : undefined}
          className={cn(
            "press mb-3 flex h-9 shrink-0 items-center justify-center gap-2 rounded-[11px] bg-accent text-[13px] font-medium text-on-accent shadow-[0_1px_2px_rgb(0_0_0/0.12),inset_0_1px_0_rgb(255_255_255/0.18)] [--press-scale:0.97] hover:bg-accent-hover",
            collapsed ? "size-9" : "w-full",
          )}
        >
          <Plus size={16} strokeWidth={2.2} />
          {!collapsed && t("New task")}
        </button>
      </Tooltip>
      <div className={cn("no-scrollbar -mx-2.5 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5", collapsed && "items-center")}>
        {row("today")}
        {row("next7")}
        {row("inbox")}

        {collapsed ? (
          <>
            {categories.length > 0 && <div className="my-1.5 h-px w-6 bg-line" />}
            {categories.map(categoryRow)}
          </>
        ) : (
          <>
            <div className="mt-3 flex h-7 items-center gap-1 px-2 text-[11px] font-medium tracking-[0.01em] text-ink-3">
              <span className="flex-1">{filtering ? t("Showing only") : t("Filter by category")}</span>
              {filtering && (
                <button onClick={clearFilter} className="-my-1 h-6 rounded-md px-1.5 text-[11.5px] font-medium text-accent-text transition-colors hover:bg-hover">
                  {t("Show all")}
                </button>
              )}
              <Tooltip label={t("New category")} side="right">
                <button
                  onClick={() => setNaming({})}
                  aria-label={t("New category")}
                  className="-my-1 flex size-6 items-center justify-center rounded-md text-ink-3 outline-none transition-colors hover:bg-hover hover:text-ink"
                >
                  <Plus size={14} />
                </button>
              </Tooltip>
            </div>
            {!categories.length && !naming && (
              <button
                onClick={() => setNaming({})}
                className="flex h-[34px] items-center gap-2.5 rounded-[10px] px-1.5 text-left text-[13.5px] text-ink-3 transition-colors hover:bg-hover hover:text-ink-2"
              >
                <span className="inline-flex size-[22px] items-center justify-center">
                  <Plus size={15} />
                </span>
                {t("New category")}
              </button>
            )}
            {categories.map(categoryRow)}
            {naming && !naming.id && (
              <NameInput
                key="new"
                initial=""
                onDone={(name) => {
                  setNaming(null);
                  if (!name) return;
                  const made = useTasks.getState().addList(name);
                  // A new category shows on its own, ready for its first task.
                  toggleFilter(made.id, true);
                  if (useTasks.getState().view === "completed" || useTasks.getState().view === "trash") setView("inbox");
                }}
              />
            )}
          </>
        )}

        <div className={cn("my-2 h-px bg-line", collapsed ? "w-6" : "mx-2")} />
        {row("completed")}
        {row("trash")}
      </div>
    </>
  );
}

/* -------------------------------- Categories -------------------------------- */

/**
 * A category as a filter: picked, it's tinted with a tick at its end; while others are picked and
 * it isn't, it fades. A task dragged onto it goes into it.
 */
function CategoryRow({
  list,
  picked,
  faded,
  count,
  collapsed,
  onClick,
  onRename,
}: {
  list: TaskList;
  picked: boolean;
  faded: boolean;
  count: number;
  collapsed?: boolean;
  onClick: () => void;
  onRename: () => void;
}) {
  const [over, setOver] = useState(false);
  const accepts = (e: DragEvent) => isTaskDrag(e) && !!useTaskDrag.getState().id;
  const button = (
    <div
      className="group/row relative"
      onDragEnter={(e) => accepts(e) && setOver(true)}
      onDragOver={(e) => {
        if (!accepts(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        if (!accepts(e)) return;
        e.preventDefault();
        const id = useTaskDrag.getState().id!;
        useTaskDrag.setState({ id: null, over: null });
        // A task that's one of several picked takes the others along.
        const ids = pickedWith(id);
        if (ids.length > 1) useTasks.getState().updateMany(ids, { listId: list.id });
        else useTasks.getState().update(id, { listId: list.id });
      }}
    >
      {over && <div className="pointer-events-none absolute inset-0 rounded-[10px] bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--accent)]" />}
      <button
        onClick={onClick}
        aria-pressed={picked}
        aria-label={collapsed ? list.name : undefined}
        className={cn(
          "relative flex h-[34px] w-full items-center gap-2.5 rounded-[10px] px-1.5 text-left text-[13.5px] transition-[background-color,color,opacity] pointer-coarse:h-10 pointer-coarse:pr-9",
          picked ? "bg-accent-soft font-medium text-accent-text hover:bg-accent-soft" : "text-ink-2 hover:bg-hover",
          faded && "opacity-55 hover:opacity-100",
          collapsed && "w-9 justify-center px-0",
        )}
      >
        <span className="inline-flex size-[22px] shrink-0 items-center justify-center">
          <ListIcon list={list} />
        </span>
        {!collapsed && <span className="flex-1 truncate">{list.name}</span>}
        {!collapsed &&
          (picked ? (
            <Check size={15} strokeWidth={2.4} className="shrink-0 group-hover/row:opacity-0 pointer-coarse:group-hover/row:opacity-100" />
          ) : (
            !!count && <span className="text-[12px] text-ink-3 tabular-nums group-hover/row:opacity-0 pointer-coarse:group-hover/row:opacity-100">{count}</span>
          ))}
      </button>
      {!collapsed && <CategoryMenu list={list} onRename={onRename} />}
    </div>
  );
  return collapsed ? (
    <Tooltip label={list.name} side="right">
      {button}
    </Tooltip>
  ) : (
    button
  );
}

/* ---------------------------------- Menus ---------------------------------- */

/** A category's ⋯: rename, icon, move, delete. */
function CategoryMenu({ list, onRename }: { list: TaskList; onRename: () => void }) {
  const lists = useTasks((s) => s.lists);
  const { stepList, deleteList } = useTasks.getState();
  const siblings = categoriesOf(lists);
  const at = siblings.findIndex((l) => l.id === list.id);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={t("More for {name}", { name: list.name })}
        onClick={(e) => e.stopPropagation()}
        className="absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-ink-3 opacity-0 outline-none transition-[opacity,background-color] group-hover/row:opacity-100 hover:bg-selected hover:text-ink focus-visible:opacity-100 data-[state=open]:bg-selected data-[state=open]:opacity-100 pointer-coarse:opacity-100"
      >
        <Ellipsis size={14} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" side="right" sideOffset={4} collisionPadding={8} className={cn(menuContentClass, "w-[220px]")}>
          <DropdownMenu.Item className={menuItemClass} onSelect={onRename}>
            <Pencil size={14} /> {t("Rename")}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} onSelect={() => openListIcon(list.id)}>
            <Smile size={14} /> {t("Change icon")}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} disabled={at <= 0} onSelect={() => stepList(list.id, -1)}>
            <ArrowUp size={14} /> {t("Move up")}
          </DropdownMenu.Item>
          <DropdownMenu.Item className={menuItemClass} disabled={at < 0 || at >= siblings.length - 1} onSelect={() => stepList(list.id, 1)}>
            <ArrowDown size={14} /> {t("Move down")}
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item
            className={menuItemClass}
            onSelect={() =>
              confirmAction({
                title: t("Delete {name}?", { name: list.name }),
                message: t("Its tasks go to Trash, where you can restore them for 30 days."),
                confirmLabel: t("Delete"),
                onConfirm: () => deleteList(list.id),
              })
            }
          >
            <Trash2 size={14} /> {t("Delete category")}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Naming a category in its place in the sidebar. An emoji at the start becomes its icon. */
function NameInput({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [value, setValue] = useState(initial);
  const done = useRef(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (name: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(name?.trim() ? name.trim() : null);
  };
  return (
    <div className="flex h-[34px] shrink-0 items-center gap-2.5 rounded-[10px] bg-solid px-1.5 shadow-[inset_0_0_0_1.5px_var(--accent)]">
      <span className="inline-flex size-[22px] shrink-0 items-center justify-center text-ink-3">
        <Tag size={15} />
      </span>
      <input
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") finish(value);
          else if (e.key === "Escape") finish(null);
        }}
        onBlur={() => finish(value)}
        maxLength={90}
        placeholder={t("Category name")}
        className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-ink outline-none placeholder:text-ink-3"
      />
    </div>
  );
}

/* ----------------------------------- Rows ----------------------------------- */

/** A view in the sidebar; a task dragged onto it takes on `drop`. */
function ViewRow({
  drop: dropTo,
  dot,
  icon,
  label,
  count,
  active,
  collapsed,
  onClick,
}: {
  drop: TaskPatch | null;
  /** Collapsed, a dot says there's something to do (Today). */
  dot?: boolean;
  icon: ReactNode;
  label: string;
  count?: number;
  active: boolean;
  collapsed?: boolean;
  onClick: () => void;
}) {
  const [over, setOver] = useState(false);
  const accepts = (e: DragEvent) => !!dropTo && isTaskDrag(e) && !!useTaskDrag.getState().id;
  const button = (
    <div
      className="group/row relative"
      onDragEnter={(e) => accepts(e) && setOver(true)}
      onDragOver={(e) => {
        if (!accepts(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        setOver(false);
        if (!accepts(e) || !dropTo) return;
        e.preventDefault();
        const id = useTaskDrag.getState().id!;
        useTaskDrag.setState({ id: null, over: null });
        const tasks = useTasks.getState();
        // A task that's one of several picked takes the others along.
        const ids = pickedWith(id);
        if (ids.length > 1) {
          if (dropTo.deleted) tasks.removeMany(ids);
          else if (dropTo.completed) tasks.completeMany(ids, true);
          else tasks.updateMany(ids, dropTo as BulkPatch);
          if (dropTo.deleted || dropTo.completed) tasks.setChecked([]);
        } else if (dropTo.deleted) tasks.remove(id);
        else if (dropTo.completed) tasks.complete(id, true);
        else tasks.update(id, dropTo);
      }}
    >
      {over && <div className="pointer-events-none absolute inset-0 rounded-[10px] bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--accent)]" />}
      {active && <motion.div layoutId="sidebar-active" transition={spring} className="absolute inset-0 rounded-[10px] bg-selected shadow-[inset_0_0_0_0.5px_var(--line)]" />}
      <button
        onClick={onClick}
        aria-current={active ? "page" : undefined}
        aria-label={collapsed ? label : undefined}
        className={cn(
          "relative flex h-[34px] w-full items-center gap-2.5 rounded-[10px] px-1.5 text-left text-[13.5px] transition-colors hover:bg-hover pointer-coarse:h-10",
          active ? "font-medium text-ink" : "text-ink-2",
          collapsed && "w-9 justify-center px-0",
        )}
      >
        <span className="inline-flex size-[22px] shrink-0 items-center justify-center">{icon}</span>
        {!collapsed && <span className="flex-1 truncate">{label}</span>}
        {!collapsed && !!count && <span className="text-[12px] text-ink-3 tabular-nums">{count}</span>}
        {collapsed && !!count && dot && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-accent" />}
      </button>
    </div>
  );
  return collapsed ? (
    <Tooltip label={label} side="right">
      {button}
    </Tooltip>
  ) : (
    button
  );
}
