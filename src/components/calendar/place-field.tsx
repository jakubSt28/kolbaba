"use client";

import { MapPin } from "lucide-react";
import { Popover } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";
import { isLink, MOCK_PLACES, placeText, type PlaceSuggestion } from "@/lib/calendar/places";
import { t } from "@/lib/i18n";
import { api, LIVE } from "@/lib/live";
import { track } from "@/lib/usage";
import { cn } from "@/lib/utils";

const WAIT_MS = 220;

/**
 * An event's Place: what's typed stays as it is, and real places and addresses matching it are
 * offered under the field; picking one puts its full address in.
 */
export function PlaceField({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  const [found, setFound] = useState<PlaceSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  // Only what the person typed is looked up: not the event's own place, nor one just picked.
  const [query, setQuery] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();

  const q = query?.trim() ?? "";
  const searching = q.length >= 3 && !isLink(q);
  // What was found for the text before stays up while the next is looked up.
  const places = searching ? found : [];

  useEffect(() => {
    if (!searching) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const results = LIVE
        ? await api.get<{ places: PlaceSuggestion[] }>(`/api/places?q=${encodeURIComponent(q)}`).then((r) => r.places, () => [])
        : MOCK_PLACES.filter((p) => placeText(p).toLowerCase().includes(q.toLowerCase()));
      if (stale) return;
      setFound(results);
      setActive(-1);
    }, WAIT_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [q, searching]);

  const shown = open && places.length > 0;
  const pick = (p: PlaceSuggestion) => {
    onChange(placeText(p));
    track("calPlacePick");
    setQuery(null);
    setFound([]);
    setOpen(false);
  };

  return (
    <Popover.Root open={shown} onOpenChange={(o) => !o && setOpen(false)}>
      <Popover.Anchor asChild>
        <input
          ref={input}
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={(e) => {
            if (!shown) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const n = places.length;
              setActive((i) => (e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1));
            } else if (e.key === "Enter" && active >= 0 && active < places.length) {
              // Enter picks the lit place instead of saving the event.
              e.preventDefault();
              pick(places[active]);
            }
          }}
          maxLength={300}
          placeholder={t("Add a place or address")}
          aria-label={t("Place")}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={list}
          aria-activedescendant={shown && active >= 0 && active < places.length ? `${list}-${active}` : undefined}
          autoComplete="off"
          className={className}
        />
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={8}
          // Typing goes on in the field while the list is open.
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.target === input.current && e.preventDefault()}
          className="glass-strong z-50 w-[min(420px,var(--radix-popover-trigger-width),calc(100vw-24px))] min-w-[260px] rounded-xl p-1 text-[13px] text-ink data-[state=open]:animate-[menu-in_140ms_ease-out]"
        >
          <div id={list} role="listbox" aria-label={t("Places")}>
            {places.map((p, i) => (
              <div
                key={`${p.name}|${p.address}`}
                id={`${list}-${i}`}
                role="option"
                aria-selected={i === active}
                // The field keeps its focus, so the keyboard stays up on a phone.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
                onMouseEnter={() => setActive(i)}
                className={cn("flex cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-1.5 select-none", i === active && "bg-hover")}
              >
                <MapPin size={14} className="mt-[3px] shrink-0 text-ink-3" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{p.name}</span>
                  {p.address && <span className="block truncate text-[12px] text-ink-3">{p.address}</span>}
                </span>
              </div>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
