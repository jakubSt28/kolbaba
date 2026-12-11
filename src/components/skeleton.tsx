"use client";

import type { CSSProperties } from "react";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * What a row will be, in grey: an email (picture, sender, subject, the start of the text), a person
 * (picture, name, address) or a task (its circle, one line).
 */
export type SkeletonShape = "mail" | "person" | "task";

const LINES: Record<SkeletonShape, string[]> = {
  mail: ["h-3.5", "h-3", "h-3"],
  person: ["h-3.5", "h-3"],
  task: ["h-3.5"],
};
// Lines of different lengths read as text; all the same reads as a table.
const WIDTHS = [[38, 72, 94], [46, 60, 88], [32, 78, 70], [52, 66, 90], [40, 84, 76], [36, 58, 92]];

const pulse = "animate-pulse rounded-full bg-hover";
const delay = (i: number): CSSProperties => ({ animationDelay: `${(i % 6) * 120}ms` });

/**
 * A list still on its way, as grey rows. It only fades in after a moment, so a list that loads at once
 * goes straight from nothing to its rows without a flash of grey in between.
 */
export function ListSkeleton({ shape = "mail", rows = 7, mobile = false }: { shape?: SkeletonShape; rows?: number; mobile?: boolean }) {
  const body = Array.from({ length: rows }, (_, i) => (
    <div
      key={i}
      className={cn("flex items-start gap-3", mobile ? "px-4 py-3" : "px-2.5 py-2.5", shape === "task" && "items-center py-2", mobile && i > 0 && "border-t border-line")}
    >
      <div className={cn("shrink-0", pulse, shape === "task" ? "size-[18px]" : "size-9")} style={delay(i)} />
      <div className="min-w-0 flex-1 space-y-2">
        {LINES[shape].map((h, line) => (
          <div key={line} className={cn(h, pulse)} style={{ width: `${WIDTHS[i % WIDTHS.length][line]}%`, ...delay(i) }} />
        ))}
      </div>
    </div>
  ));
  return (
    <div role="status" aria-busy aria-label={t("Loading…")} className="animate-[fade-in_200ms_ease-out_300ms_both]">
      {mobile ? <div className="overflow-hidden rounded-[20px] bg-solid shadow-[var(--shadow-panel)]">{body}</div> : body}
    </div>
  );
}

/** Cards still on their way (Orders, Travel and the other smart views), faded in late like the rows. */
export function CardsSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div role="status" aria-busy aria-label={t("Loading…")} className="flex animate-[fade-in_200ms_ease-out_300ms_both] flex-col gap-2 pt-1">
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="h-[76px] animate-pulse rounded-[14px] bg-hover" style={delay(i)} />
      ))}
    </div>
  );
}
