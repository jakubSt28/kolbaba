"use client";

import { t } from "@/lib/i18n";
import { moveToDescription } from "@/lib/tasks/description";
import { TASK_TITLE_LIMIT } from "@/lib/tasks/types";
import type { QuickDraft } from "@/lib/tasks/store";

export function DraftDescription({ title, description, tooLarge, change }: {
  title: string;
  description?: string;
  tooLarge: boolean;
  change: (patch: Partial<QuickDraft>) => void;
}) {
  return (
    <>
      {title.length > TASK_TITLE_LIMIT && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-x-1 px-1 text-[13px]">
          <span className="text-danger">{t("Shorten the title to {limit} characters.", { limit: TASK_TITLE_LIMIT })}</span>
          <button type="button" className="min-h-11 font-semibold text-accent-text" onMouseDown={(e) => e.preventDefault()}
            onClick={() => change(moveToDescription(title, description))}>
            {t("Move text to description")}
          </button>
        </div>
      )}
      {description !== undefined && (
        <textarea
          data-no-swipe
          rows={2}
          value={description}
          aria-label={t("Task description")}
          placeholder={t("Task description")}
          aria-invalid={tooLarge}
          onChange={(e) => change({ description: e.target.value })}
          className="block w-full resize-none overflow-y-auto rounded-xl bg-hover px-2 py-1.5 text-[14px] leading-5 text-ink-2 outline-none focus-visible:ring-1 focus-visible:ring-accent"
        />
      )}
      {tooLarge && <div role="alert" className="px-2 py-1 text-[13px] text-danger">{t("Shorten the description before saving.")}</div>}
    </>
  );
}
