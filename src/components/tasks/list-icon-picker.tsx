"use client";

import { ImagePlus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useRef, useState } from "react";
import { create } from "zustand";
import { t } from "@/lib/i18n";
import { splitEmoji } from "@/lib/tasks/logic";
import { useTasks } from "@/lib/tasks/store";
import { cn } from "@/lib/utils";
import { ImageCropper } from "../image-cropper";
import { ListIcon } from "./task-bits";

const usePicker = create<{ id: string | null }>(() => ({ id: null }));

/** Opens the icon picker for a list or folder. */
export const openListIcon = (id: string) => usePicker.setState({ id });

/** Emoji that suit lists, for a quick pick; any other can be typed or pasted below them. */
const EMOJI = [
  "📥", "⭐", "🔥", "💡", "✅", "📌", "🎯", "🚀",
  "💼", "🏢", "📊", "💰", "🧾", "📞", "✉️", "🗓️",
  "🏡", "🛒", "🍳", "🧹", "🌱", "🐶", "👶", "❤️",
  "📚", "✍️", "🎨", "🎵", "🎮", "🎬", "📷", "🧠",
  "🏃", "🧘", "💊", "✈️", "🚗", "🎁", "🎉", "🌙",
];

/** A picture is cut to a square this big: sharp next to a list at 3×, and a few kB. */
const IMAGE_PX = 96;

/**
 * A list's icon: one of the emoji, any emoji typed in, or a picture of the user's own (a logo, a
 * photo), cut to a square. "Plain icon" goes back to the list icon.
 */
export function ListIconPickerHost() {
  const id = usePicker((s) => s.id);
  const list = useTasks((s) => s.lists.find((l) => l.id === id));
  const [cropping, setCropping] = useState<File | null>(null);
  const [typed, setTyped] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const close = () => {
    usePicker.setState({ id: null });
    setCropping(null);
    setTyped("");
  };
  const pick = (icon: { emoji: string | null; image: string | null }) => {
    if (list) useTasks.getState().setListIcon(list.id, icon);
    close();
  };
  const typedEmoji = typed.trim() ? splitEmoji(`${typed.trim()} x`).emoji : null;

  return (
    <Dialog.Root open={!!list} onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="top-dim fixed inset-0 z-50 bg-black/25 data-[state=open]:animate-[fade-in_160ms_ease-out]" />
        <Dialog.Content
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="glass-strong fixed top-1/2 left-1/2 z-50 w-[min(380px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[22px] p-5 text-ink shadow-[var(--shadow-float)] outline-none"
        >
          {list && (
            <>
              <div className="mb-4 flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-hover">
                  <ListIcon list={list} size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <Dialog.Title className="text-[17px] font-semibold tracking-[-0.01em]">{t("Icon")}</Dialog.Title>
                  <Dialog.Description className="truncate text-[12.5px] text-ink-3">{list.name}</Dialog.Description>
                </div>
                <Dialog.Close aria-label={t("Close")} className="-m-1 flex size-8 items-center justify-center rounded-full text-ink-3 outline-none hover:bg-hover hover:text-ink focus-visible:bg-hover">
                  <X size={16} />
                </Dialog.Close>
              </div>

              {cropping ? (
                <ImageCropper file={cropping} out={IMAGE_PX} frame={220} onCancel={() => setCropping(null)} onDone={(image) => pick({ emoji: null, image })} />
              ) : (
                <>
                  <div className="grid grid-cols-8 gap-1">
                    {EMOJI.map((e) => (
                      <button
                        key={e}
                        onClick={() => pick({ emoji: e, image: null })}
                        aria-label={e}
                        className={cn(
                          "flex aspect-square items-center justify-center rounded-[9px] text-[19px] transition-colors hover:bg-hover",
                          list.emoji === e && !list.image && "bg-accent-soft shadow-[inset_0_0_0_1.5px_var(--accent)]",
                        )}
                      >
                        {e}
                      </button>
                    ))}
                  </div>

                  <form
                    className="mt-3 flex items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (typedEmoji) pick({ emoji: typedEmoji, image: null });
                    }}
                  >
                    <input
                      value={typed}
                      onChange={(e) => setTyped(e.target.value)}
                      maxLength={16}
                      placeholder={t("Or type any emoji")}
                      aria-label={t("Or type any emoji")}
                      className="h-9 min-w-0 flex-1 rounded-[10px] bg-hover px-3 text-[14px] outline-none placeholder:text-ink-3 focus:bg-solid focus:shadow-[inset_0_0_0_1.5px_var(--accent)]"
                    />
                    <button
                      type="submit"
                      disabled={!typedEmoji}
                      className="h-9 shrink-0 rounded-[10px] px-3 text-[13px] font-medium text-accent-text transition-colors hover:bg-hover disabled:text-ink-3 disabled:hover:bg-transparent"
                    >
                      {t("Use")}
                    </button>
                  </form>

                  <div className="mt-4 flex gap-2">
                    <input
                      ref={file}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) setCropping(f);
                      }}
                    />
                    <button
                      onClick={() => file.current?.click()}
                      className="press flex h-10 flex-1 items-center justify-center gap-2 rounded-[12px] bg-accent text-[13.5px] font-medium text-on-accent [--press-scale:0.97] hover:bg-accent-hover"
                    >
                      <ImagePlus size={16} /> {list.image ? t("Another picture") : t("Upload a picture")}
                    </button>
                    {(list.emoji || list.image) && (
                      <button
                        onClick={() => pick({ emoji: null, image: null })}
                        className="h-10 shrink-0 rounded-[12px] px-3 text-[13.5px] font-medium text-ink-2 shadow-[inset_0_0_0_0.5px_var(--line)] transition-colors hover:bg-hover hover:text-ink"
                      >
                        {t("Plain icon")}
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-[12px] leading-snug text-ink-3">{t("A logo or a photo works. You cut it to a square next.")}</p>
                </>
              )}
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
