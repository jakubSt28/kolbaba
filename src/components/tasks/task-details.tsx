"use client";

import { TaskItem, TaskList as TaskListExtension } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor } from "@tiptap/react";
import type { EditorView } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import { ArchiveRestore, CalendarDays, Check, ChevronDown, ChevronLeft, CircleSlash, Ellipsis, MousePointerClick, Repeat, Trash2, Undo2 } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCalendar } from "@/lib/calendar/store";
import { useMail } from "@/lib/store";
import { linkedConversation } from "@/lib/tasks/mail-link";
import { intlLocale, t } from "@/lib/i18n";
import { dayFrom, dueLabel, isOverdue, longDueLabel, priorityLabel } from "@/lib/tasks/logic";
import { ruleLabel } from "@/lib/tasks/repeat";
import { useTasks } from "@/lib/tasks/store";
import { TASK_TITLE_LIMIT, TRASH_DAYS, type Task } from "@/lib/tasks/types";
import { useNow } from "@/lib/use-now";
import { track } from "@/lib/usage";
import { cn } from "@/lib/utils";
import { BlockGutter } from "../editor/block-menu";
import { FormatBubble } from "../editor/composer";
import { settle } from "../editor/settle";
import { SlashCommand } from "../editor/slash-command";
import { menuContentClass, menuItemClass } from "../ui";
import { confirmTaskDeletion, DatePicker, ListIcon, PriorityFlag, PriorityMenu, TaskCheck, TextSaveStatus } from "./task-bits";
import { ListChoices } from "./task-list";

const formatDate = (ms: number) => new Intl.DateTimeFormat(intlLocale(), { day: "numeric", month: "long", year: "numeric" }).format(new Date(ms));

/** Keep frequent actions within thumb reach on phones and above the title on desktop. */
export function TaskDetails({ mobile, onBack }: { mobile?: boolean; onBack?: () => void }) {
  const task = useTasks((s) => s.tasks.find((x) => x.id === s.selectedId));
  if (!task) return mobile ? null : <Nothing />;
  // A fresh editor for each task: its own text and its own undo.
  return <Details key={task.id} task={task} mobile={mobile} onBack={onBack} />;
}

function Nothing() {
  return (
    <div className="flex h-full flex-col items-center justify-center px-8 text-center text-ink-3">
      <MousePointerClick size={28} strokeWidth={1.5} className="mb-3 opacity-60" />
      <p className="max-w-[240px] text-[13.5px] leading-relaxed">{t("Click a task to see its details and write a description.")}</p>
    </div>
  );
}

function Details({ task, mobile, onBack }: { task: Task; mobile?: boolean; onBack?: () => void }) {
  const now = new Date(useNow());
  const { update, updateMany, complete, remove, restore } = useTasks.getState();
  const trashed = task.deletedAt !== null;
  const done = task.completedAt !== null;
  const overdue = isOverdue(task, now);
  const notesRef = useRef<{ focus: () => void } | null>(null);

  const controls = (
    <>
      <DatePicker
        value={{ due: task.due, time: task.time, repeat: task.repeat }}
        onChange={(v) => mobile ? updateMany([task.id], v) : update(task.id, v)}
      >
        <button
          disabled={trashed}
          className={cn(
            "flex h-8 pointer-coarse:h-11 min-w-0 items-center gap-1.5 rounded-[9px] px-2 text-[13.5px] transition-colors hover:bg-hover data-[state=open]:bg-hover disabled:pointer-events-none",
            !task.due ? "text-ink-3" : done ? "text-ink-2" : overdue ? "text-danger" : task.due === dayFrom(now, 0) ? "text-accent-text" : "text-ink-2",
          )}
        >
          <CalendarDays size={16} className="shrink-0" />
          <span className={mobile ? "line-clamp-2 text-left leading-4" : "truncate"}>{task.due ? (mobile ? dueLabel(task, now) : longDueLabel(task, now)) : t("Date")}</span>
          {task.due && task.repeat && <Repeat size={13} aria-label={ruleLabel(task.repeat, task.due)} className="shrink-0" />}
        </button>
      </DatePicker>
      <span className="flex-1" />
      <PriorityMenu value={task.priority} onChange={(priority) => mobile ? updateMany([task.id], { priority }) : update(task.id, { priority })}>
        <button disabled={trashed} aria-label={priorityLabel(task.priority)} title={priorityLabel(task.priority)} className="flex size-8 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-[9px] transition-colors hover:bg-hover data-[state=open]:bg-hover disabled:opacity-50">
          <PriorityFlag priority={task.priority} size={17} />
        </button>
      </PriorityMenu>
    </>
  );
  const stamp = done ? t("Completed on {date}", { date: formatDate(task.completedAt!) }) : t("Created on {date}", { date: formatDate(task.createdAt) });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("flex shrink-0 items-center gap-2 border-b border-line", mobile ? "min-h-14 px-2 pt-[max(6px,env(safe-area-inset-top))] pb-1.5" : "h-14 px-4")}>
        {mobile && (
          <button onClick={onBack} aria-label={t("Back")} className="press flex size-11 shrink-0 items-center justify-center rounded-full text-ink [--press-scale:0.9]">
            <ChevronLeft size={22} />
          </button>
        )}
        {mobile ? (
          <>
            <ListPicker task={task} disabled={trashed} />
            <span className="flex-1" />
          </>
        ) : (
          <>
            <TaskCheck task={task} disabled={trashed} onToggle={() => complete(task.id, !done)} />
            <span className="mx-1 h-4 w-px shrink-0 bg-line" />
            {controls}
          </>
        )}
        <DropdownMenu.Root modal={false}>
          <DropdownMenu.Trigger aria-label={t("More")} className="flex size-8 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-[9px] text-ink-3 outline-none transition-colors hover:bg-hover hover:text-ink data-[state=open]:bg-hover">
            <Ellipsis size={17} />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={8} className={menuContentClass}>
              {trashed ? (
                <>
                  <DropdownMenu.Item className={menuItemClass} onSelect={() => restore(task.id)}>
                    <ArchiveRestore size={14} /> {t("Restore")}
                  </DropdownMenu.Item>
                  <DropdownMenu.Item className={menuItemClass} onSelect={() => confirmTaskDeletion([task.id])}>
                    <Trash2 size={14} /> {t("Delete forever")}
                  </DropdownMenu.Item>
                </>
              ) : (
                <DropdownMenu.Item
                  className={menuItemClass}
                  onSelect={() => {
                    remove(task.id);
                    onBack?.();
                  }}
                >
                  <Trash2 size={14} /> {t("Delete")}
                </DropdownMenu.Item>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>

      <TextSaveStatus id={task.id} detail />
      {trashed && (
        <div className="mx-4 mt-3 flex shrink-0 items-center gap-3 rounded-[12px] bg-hover px-3 py-2.5 text-[13px] text-ink-2">
          <Trash2 size={15} className="shrink-0 text-ink-3" />
          <span className="flex-1">{t("In Trash. It's deleted for good on {date}.", { date: formatDate(task.deletedAt! + TRASH_DAYS * 86_400_000) })}</span>
          <button onClick={() => restore(task.id)} className="h-7 pointer-coarse:h-11 shrink-0 rounded-[8px] px-2.5 text-[12.5px] font-medium text-accent-text hover:bg-selected">
            {t("Restore")}
          </button>
        </div>
      )}

      <div className={cn("min-h-0 flex-1 overflow-y-auto pt-4", mobile ? "flex flex-col px-5 pb-4 [&>*]:shrink-0" : "pr-6 pb-16 pl-10")}>
        <Title task={task} readOnly={trashed} onEnter={() => notesRef.current?.focus()} />
        <Notes task={task} readOnly={trashed} focusRef={notesRef} />
        {mobile && <p className="mt-auto pt-8 text-[12px] text-ink-3">{stamp}</p>}
      </div>

      {mobile ? (
        !trashed && (
          <div className="flex shrink-0 items-center gap-1 border-t border-line px-3 pt-2 pb-[max(8px,var(--safe-bottom))]">
            {controls}
            <button
              onClick={() => {
                complete(task.id, !done);
                onBack?.();
              }}
              className="press flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 text-[14px] font-medium text-on-accent"
            >
              {done ? <Undo2 size={17} /> : <Check size={17} />}
              {done ? t("Not done") : t("Done")}
            </button>
          </div>
        )
      ) : (
        <div className="flex shrink-0 items-center gap-2 border-t border-line py-1.5 pr-5 pl-3 text-[12px] text-ink-3">
          <ListPicker task={task} disabled={trashed} />
          <span className="flex-1" />
          <span className="truncate">{stamp}</span>
        </div>
      )}
    </div>
  );
}

/** The title, saved as it's typed; Enter goes on to the description. */
function Title({ task, readOnly, onEnter }: { task: Task; readOnly: boolean; onEnter: () => void }) {
  const [value, setValue] = useState(task.title);
  const ref = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saved = useRef(task.title);
  const valueRef = useRef(value);
  const id = task.id;
  const save = useCallback(
    (text: string) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      const title = text.replace(/\s+/g, " ").trim();
      if (title === saved.current) return;
      saved.current = title;
      useTasks.getState().update(id, { title });
    },
    [id],
  );

  // Unsaved words go with the task when another one opens.
  useEffect(() => {
    const flush = () => save(valueRef.current);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [save]);

  // Rewritten elsewhere (in the list's row, by an agent): shown here too, unless it's being written here right now.
  useEffect(() => {
    if (task.title === saved.current || document.activeElement === ref.current) return;
    saved.current = task.title;
    valueRef.current = task.title;
    setValue(task.title);
  }, [task.title]);

  // As tall as what's written.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  // A new task opened from the list with nothing in it yet: straight to writing.
  useEffect(() => {
    if (!task.title && !readOnly) ref.current?.focus({ preventScroll: true });
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <textarea
      data-no-swipe
      ref={ref}
      rows={1}
      value={value}
      readOnly={readOnly}
      placeholder={t("What needs doing?")}
      maxLength={TASK_TITLE_LIMIT}
      aria-label={t("Title")}
      onChange={(e) => {
        const text = e.target.value;
        setValue(text);
        valueRef.current = text;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => save(text), 500);
      }}
      onBlur={() => save(value)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.nativeEvent.isComposing) {
          e.preventDefault();
          save(value);
          onEnter();
        }
      }}
      className="block w-full resize-none overflow-hidden bg-transparent text-[20px] leading-snug font-semibold tracking-[-0.015em] text-ink outline-none placeholder:text-ink-3/70"
    />
  );
}

/**
 * A click on a link in the description opens it, with ⌘ or without: in a new tab, and from the installed app in the
 * device's own browser. Only web links, and without a way back to this window (noopener). Not while the text can't be
 * edited: there the link opens by itself, as any link does.
 */
function openLink(view: EditorView, e: MouseEvent) {
  if (e.button !== 0 || !view.editable) return false;
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!a || !view.dom.contains(a) || !/^https?:$/.test(a.protocol)) return false;
  // The browser's own way (Safari's ⌘-click in editable text) would open it a second time.
  e.preventDefault();
  const threadId = linkedConversation(a.href, window.location.origin);
  if (threadId && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
    useCalendar.getState().setMode("mail");
    void useMail.getState().openThreadById(threadId);
  } else window.open(a.href, "_blank", "noopener,noreferrer");
  return true;
}

/** The description: the same editor as an email, with / for headings, lists and to-dos. Saved as it's written. */
function Notes({ task, readOnly, focusRef }: { task: Task; readOnly: boolean; focusRef: React.RefObject<{ focus: () => void } | null> }) {
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<string | null>(null);
  const counted = useRef(false);
  const id = task.id;

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current === null) return;
    const notes = pending.current;
    pending.current = null;
    useTasks.getState().update(id, { notes });
  }, [id]);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
      }),
      TaskListExtension,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: ({ node }) => (node.type.name === "heading" ? t("Heading") : t("Add a description, or press / for blocks…")),
      }),
      SlashCommand.configure({ blocksOnly: true }),
    ],
    content: task.notes,
    onMount: settle,
    editorProps: { attributes: { "aria-label": t("Task description"), class: "editor-root min-h-[160px] outline-none", spellcheck: "true" }, handleDOMEvents: { click: openLink } },
    onUpdate: ({ editor }) => {
      pending.current = editor.isEmpty ? "" : editor.getHTML();
      if (!counted.current) {
        counted.current = true;
        track("taskNotes");
      }
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 600);
    },
    onBlur: flush,
  });

  useEffect(() => {
    focusRef.current = { focus: () => editor?.commands.focus("start") };
  }, [editor, focusRef]);

  // What's written goes with the task when another one opens (or the window closes).
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  return (
    <div ref={box} data-no-swipe className="editor group/editor relative mt-3 text-[14.5px] [&_.ProseMirror_a]:cursor-pointer">
      {editor && !readOnly && <BlockGutter editor={editor} containerRef={box} />}
      <EditorContent editor={editor} />
      {editor && !readOnly && <FormatBubble editor={editor} snippets={false} />}
    </div>
  );
}

/** The list a task is in, at the foot of its details as in TickTick; a click moves it to another. */
function ListPicker({ task, disabled }: { task: Task; disabled: boolean }) {
  const list = useTasks((s) => s.lists.find((l) => l.id === task.listId));
  const hasLists = useTasks((s) => s.lists.some((l) => l.kind === "list"));
  const label = list ? list.name : t("No category");
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        disabled={disabled || !hasLists}
        className="flex h-8 pointer-coarse:h-11 min-w-0 items-center gap-1.5 rounded-[8px] px-2 text-[12.5px] text-ink-2 outline-none transition-colors hover:bg-hover data-[state=open]:bg-hover disabled:hover:bg-transparent"
      >
        {list ? <ListIcon list={list} size={14} /> : <CircleSlash size={14} />}
        <span className="truncate">{label}</span>
        {hasLists && !disabled && <ChevronDown size={13} className="shrink-0 text-ink-3" />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="top" align="start" sideOffset={6} collisionPadding={8} className={cn(menuContentClass, "max-h-[60vh] w-[220px] overflow-y-auto")}>
          <ListChoices current={task.listId} onPick={(listId) => useTasks.getState().update(task.id, { listId })} Item={DropdownMenu.Item} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
