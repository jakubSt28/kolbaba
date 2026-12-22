"use client";

import { Command } from "cmdk";
import { CheckCircle2, Circle, Search, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useMemo, useRef, useState } from "react";
import { useBackButton } from "@/lib/back-button";
import { t } from "@/lib/i18n";
import { dueLabel } from "@/lib/tasks/logic";
import { taskMatches } from "@/lib/tasks/search";
import { useTaskDraft, useTasks } from "@/lib/tasks/store";
import { useNow } from "@/lib/use-now";

export function TaskResults({ query, close, onPick, initialLimit = 20 }: {
  query: string;
  close: () => void;
  onPick?: (id: string, limit: number) => void;
  initialLimit?: number;
}) {
  const tasks = useTasks((s) => s.tasks);
  const lists = useTasks((s) => s.lists);
  const trash = useTasks((s) => s.view === "trash");
  const more = useTasks((s) => s.moreCompleted);
  const loading = useTasks((s) => s.loadingMore);
  const draft = useTaskDraft();
  const now = new Date(useNow());
  const hits = useMemo(() => taskMatches(tasks, query, trash), [tasks, query, trash]);
  const [limit, setLimit] = useState(initialLimit);
  if (!query.trim()) return null;
  const item = "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-ink data-[selected=true]:bg-selected";
  const store = useTasks.getState();
  return (
    <Command.Group heading={trash ? t("Trash") : t("Tasks")} className="px-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-3">
      {hits.slice(0, limit).map((task) => {
        const Icon = task.completedAt ? CheckCircle2 : Circle;
        const list = lists.find((l) => l.id === task.listId);
        return (
          <Command.Item key={task.id} value={`task-hit-${task.id}`} className={item} onSelect={() => {
            store.setChecked([]);
            onPick?.(task.id, limit);
            store.select(task.id);
            if (!onPick) close();
          }}>
            <Icon size={16} className="shrink-0 text-ink-2" />
            <span className="min-w-0">
              <span className={onPick ? "line-clamp-2 wrap-anywhere" : "block truncate"}>{task.title}</span>
              <span className="block truncate text-xs text-ink-2">
                {[list?.name ?? t("No category"), trash ? t("Trash") : task.completedAt ? t("Completed") : dueLabel(task, now) || t("No date")].join(" · ")}
              </span>
            </span>
          </Command.Item>
        );
      })}
      {!hits.length && <Command.Item value="task-hit-none" disabled className="px-3 py-2 text-sm text-ink-2">{t("No matching tasks.")}</Command.Item>}
      {!hits.length && !trash && !draft.text && !draft.date && !draft.priority && draft.listId === undefined && (
        <Command.Item value="task-action-new" className={item} onSelect={() => {
          if (store.view === "completed") store.setView("inbox");
          store.select(null);
          store.setChecked([]);
          useTaskDraft.setState({ text: query.trim() });
          close();
          if (!onPick) store.focusAdd();
        }}>
          <span className="truncate">{t("New task")} · {query.trim()}</span>
        </Command.Item>
      )}
      {hits.length > limit ? (
        <Command.Item value="task-action-more" className={item} onSelect={() => setLimit(limit + 20)}>{t("Show more tasks")}</Command.Item>
      ) : more && !trash && (
        <Command.Item value="task-action-older" className={item} disabled={loading} onSelect={() => void store.loadMore()}>{t("Search older completed tasks")}</Command.Item>
      )}
    </Command.Group>
  );
}

export function PhoneTaskSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = useTasks((s) => !!s.selectedId && s.tasks.some((task) => task.id === s.selectedId));
  const list = useRef<HTMLDivElement>(null);
  const creating = useRef(false);
  const [position, setPosition] = useState<{ id: string; top: number; limit: number } | null>(null);
  // A result temporarily replaces search. Only dismissing search clears the query.
  const visible = open && !selected;
  const close = () => {
    setOpen(false);
    setPosition(null);
    setQuery("");
  };
  useBackButton(visible, close);
  return (
    <Dialog.Root open={visible} onOpenChange={(value) => value ? setOpen(true) : close()}>
      <Dialog.Trigger aria-label={t("Search tasks")} className="glass press flex size-11 shrink-0 items-center justify-center rounded-full text-ink">
        <Search size={18} />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/20" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            if (!creating.current) return;
            e.preventDefault();
            creating.current = false;
            useTasks.getState().focusAdd();
          }}
          onOpenAutoFocus={(e) => {
            if (!position) return;
            e.preventDefault();
            // Keep the keyboard closed while browsing the results.
            list.current?.focus({ preventScroll: true });
            requestAnimationFrame(() => list.current?.scrollTo({ top: position.top }));
          }}
          className="sheet keyboard-search fixed inset-x-2 top-[max(12px,env(safe-area-inset-top))] z-50 mx-auto max-w-lg overflow-hidden rounded-[20px] outline-none">
          <Dialog.Title className="sr-only">{t("Search tasks")}</Dialog.Title>
          <Command defaultValue={position ? `task-hit-${position.id}` : undefined} shouldFilter={false} label={t("Search tasks")}>
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search size={17} className="text-ink-2" />
              <Command.Input value={query} onValueChange={(value) => { setQuery(value); setPosition(null); }} placeholder={t("Search tasks")} className="h-14 min-w-0 flex-1 text-[16px] outline-none" />
              <Dialog.Close aria-label={t("Close")} className="flex size-11 items-center justify-center"><X size={18} /></Dialog.Close>
            </div>
            <Command.List ref={list} tabIndex={-1} className="max-h-[42dvh] overflow-y-auto overscroll-contain outline-none">
              <TaskResults
                key={query}
                query={query}
                close={() => { creating.current = true; close(); }}
                initialLimit={position?.limit}
                onPick={(id, limit) => setPosition({ id, limit, top: list.current?.scrollTop ?? 0 })}
              />
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
