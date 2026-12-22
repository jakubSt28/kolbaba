import { EVENT_REMINDER_CHOICES, type EventInput } from "./types";

export type Unfinished = {
  eventId?: string;
  draft: EventInput;
  guest: string;
  reminder?: number | null;
  unconfirmed?: boolean;
};

// Only new events survive a reload. An old edit could overwrite a later change
// to the same event, including its guest list.
const key = "kolbaba:new-event";

export function forgetEventDraft() {
  try {
    sessionStorage.removeItem(key);
  } catch {}
}

export function rememberEventDraft(owner: string | undefined, entry: Unfinished) {
  if (!owner || entry.eventId) return;
  try {
    sessionStorage.setItem(key, JSON.stringify({ owner, entry }));
  } catch {
    // The editor can still keep the draft in memory.
  }
}

export function recoverEventDraft(owner: string | undefined): Unfinished | null {
  if (!owner) return null;
  try {
    const record = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (record?.owner !== owner) return null;
    const entry: Unfinished = record.entry;
    const { draft, guest, reminder } = entry;
    if (entry.eventId !== undefined || typeof guest !== "string") return null;
    if (reminder != null && !(EVENT_REMINDER_CHOICES as readonly number[]).includes(reminder)) return null;
    if (![draft.calendarId, draft.title, draft.description, draft.location, draft.start, draft.end, draft.timeZone].every((v) => typeof v === "string")) return null;
    if (typeof draft.allDay !== "boolean" || (draft.recurrence !== null && typeof draft.recurrence !== "string")) return null;
    if (![draft.start, draft.end].every((v) => Number.isFinite(Date.parse(v)) && (!draft.allDay || /^\d{4}-\d{2}-\d{2}$/.test(v)))) return null;
    if (!Array.isArray(draft.attendees) || !draft.attendees.every((a) => typeof a.email === "string" && typeof a.name === "string")) return null;
    return entry;
  } catch {
    return null;
  }
}
