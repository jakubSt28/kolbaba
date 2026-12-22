"use client";

import { Link2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { create } from "zustand";
import { useBackButton } from "@/lib/back-button";
import { useCalendar } from "@/lib/calendar/store";
import { t } from "@/lib/i18n";
import { LIVE } from "@/lib/live";
import { useMail } from "@/lib/store";
import { descriptionHtml, DESCRIPTION_HTML_LIMIT } from "@/lib/tasks/description";
import { DraftDescription } from "./draft-description";
import { dayFrom } from "@/lib/tasks/logic";
import { conversationNote } from "@/lib/tasks/mail-link";
import { useTasks, type QuickDraft } from "@/lib/tasks/store";
import { recoverDraft, rememberDraft } from "@/lib/tasks/unsaved";
import { TASK_TITLE_LIMIT, type Task } from "@/lib/tasks/types";
import type { Thread } from "@/lib/types";
import { cn } from "@/lib/utils";
import { TaskOptions } from "./task-list";

type MailTask = Required<Pick<QuickDraft, "text" | "date" | "listId" | "priority">> & { threadId: string; description?: string };
const useSheet = create<{ draft: MailTask | null; original: MailTask | null }>(() => ({ draft: null, original: null }));
const close = () => useSheet.setState({ draft: null, original: null });
const owner = () => LIVE ? useMail.getState().user?.id : undefined;

export function openMailTask(thread: Thread) {
  // A subject is literal. Even a trailing time or "tomorrow" belongs to the sender's words.
  const original: MailTask = {
    threadId: thread.id,
    text: thread.subject || "",
    date: { due: dayFrom(new Date(), 0), time: null, repeat: null },
    listId: null,
    priority: 0,
  };
  const saved = recoverDraft(owner(), thread.id);
  const draft = saved?.date && saved.listId !== undefined && saved.priority !== undefined
    ? { ...original, text: saved.text, description: saved.description, date: saved.date, priority: saved.priority, listId: saved.listId }
    : original;
  useSheet.setState({ draft, original: saved ? original : null });
  void useTasks.getState().init();
}

function reportResult(task: Task | null) {
  useMail.getState().pushToast({
    message: task ? t("Task created") : t("Task not saved"),
    icon: task ? undefined : "error",
    duration: task ? 5000 : 8500,
    action: {
      label: task ? t("Open task") : t("Tasks"),
      run: () => {
        useCalendar.getState().setMode("tasks");
        const store = useTasks.getState();
        store.setChecked([]);
        store.select(task && store.tasks.some((x) => x.id === task.id) ? task.id : null);
      },
    },
  });
}

export function MailTaskHost({ mobile }: { mobile: boolean }) {
  const draft = useSheet((s) => s.draft);
  useBackButton(mobile && !!draft, close);
  if (!draft) return null;
  return <MailTaskForm draft={draft} mobile={mobile} />;
}

function MailTaskForm({ draft, mobile }: { draft: MailTask; mobile: boolean }) {
  const original = useSheet((s) => s.original);
  const missingList = useTasks((s) => draft.listId !== null && !s.lists.some((list) => list.id === draft.listId));
  const title = draft.text.trim();
  const tooLong = title.length > TASK_TITLE_LIMIT;
  const description = descriptionHtml(draft.description);
  const tooLarge = description.length > DESCRIPTION_HTML_LIMIT;
  const compact = mobile && (tooLong || draft.description !== undefined);
  const pick = (patch: Partial<QuickDraft>) => {
    const next = { ...draft, ...patch };
    rememberDraft(owner(), next, draft.threadId);
    useSheet.setState({ draft: next });
  };
  const reset = () => {
    rememberDraft(owner(), null, draft.threadId);
    useSheet.setState({ draft: original, original: null });
  };
  const submit = () => {
    if (!title || tooLong || tooLarge || missingList || !useSheet.getState().draft) return;
    const notes = description + conversationNote(window.location.origin, draft.threadId, t("Open conversation"));
    useTasks.getState().add({ title, notes, ...draft.date, priority: draft.priority, listId: draft.listId }, reportResult);
    rememberDraft(owner(), null, draft.threadId);
    close();
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/25" />
        <Dialog.Content
          data-mail-task
          onOpenAutoFocus={(e) => { if (mobile && title) e.preventDefault(); }}
          className={cn(
            "fixed z-50 max-h-[90dvh] overflow-y-auto overscroll-contain bg-solid p-4 text-ink shadow-[var(--shadow-float)] outline-none",
            mobile
              ? "keyboard-sheet inset-x-0 bottom-0 mx-auto max-w-lg rounded-t-[22px] pb-[max(16px,var(--safe-bottom))] keyboard:py-1"
              : "top-1/2 left-1/2 w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-[20px]",
          )}
        >
          <div className={cn("mb-2 flex items-center justify-between keyboard:mb-0", compact && "keyboard:absolute keyboard:top-1 keyboard:right-6 keyboard:z-10")}>
            <Dialog.Title className={cn("font-semibold", compact && "keyboard:sr-only")}>{t("Create task from email")}</Dialog.Title>
            <Dialog.Close aria-label={t("Close")} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-hover"><X size={18} /></Dialog.Close>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <div className="rounded-[14px] bg-hover px-2 focus-within:ring-1 focus-within:ring-accent">
              <textarea
                aria-label={t("New task")}
                aria-invalid={tooLong}
                placeholder={t("New task")}
                value={draft.text}
                onChange={(e) => pick({ text: e.target.value.replace(/[\r\n]+/g, " ") })}
                rows={2}
                enterKeyHint="done"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
                className={cn("block w-full resize-none bg-transparent px-2 py-3 text-[16px] leading-5 outline-none", compact && "keyboard:py-1.5 keyboard:pr-10")}
              />
              <DraftDescription title={title} description={draft.description} tooLarge={tooLarge} change={pick} />
              <div className="flex items-center gap-1 border-t border-line text-[13px]">
                <TaskOptions date={draft.date} listId={draft.listId} priority={draft.priority} pick={pick} />
              </div>
            </div>
            {original && <button type="button" className="min-h-11 text-sm font-medium text-accent-text keyboard:hidden" onClick={reset}>{t("Reset to subject")}</button>}
            <Dialog.Description className="my-3 flex items-center gap-2 text-[13px] text-ink-2 keyboard:sr-only">
              <Link2 size={16} className="shrink-0" /> {t("The task will link back to this conversation.")}
            </Dialog.Description>
            <button type="submit" onMouseDown={(e) => e.preventDefault()} disabled={!title || tooLong || tooLarge || missingList} className="press h-12 keyboard:sticky keyboard:bottom-0 keyboard:mt-2 w-full rounded-xl bg-accent text-[15px] font-medium text-on-accent disabled:opacity-50">
              {t("Add task")}
            </button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
