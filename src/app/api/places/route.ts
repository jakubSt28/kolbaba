import { withUser } from "@/server/auth/session";
import { HttpError } from "@/server/http-error";
import { requestLocale } from "@/server/i18n";
import { findPlaces, type Near } from "@/server/places";

const WINDOW_MS = 10 * 60_000;
const MAX = 200;
/** Searches per person in this instance: suggestions come with typing, so no row in the database for each. */
const counts = new Map<string, { start: number; n: number }>();

function count(userId: string) {
  const now = Date.now();
  const c = counts.get(userId);
  if (!c || now - c.start > WINDOW_MS) {
    if (counts.size > 5000) counts.clear();
    counts.set(userId, { start: now, n: 1 });
    return;
  }
  if (++c.n > MAX) throw new HttpError(429, "Too many attempts. Try again in {minutes} min.", "rate_limited", { minutes: 10 });
}

/** The rough area Vercel puts on every request, so places nearby come first. Not stored anywhere. */
function near(req: Request): Near | undefined {
  const lat = Number(req.headers.get("x-vercel-ip-latitude"));
  const lon = Number(req.headers.get("x-vercel-ip-longitude"));
  if (!req.headers.get("x-vercel-ip-latitude") || !Number.isFinite(lat) || !Number.isFinite(lon)) return undefined;
  return { lat, lon };
}

/** Places and addresses for what's typed in an event's Place field (`q`). */
export const GET = withUser(async (user, req) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 200);
  count(user.id);
  const places = await findPlaces(q, { locale: requestLocale(req), near: near(req) });
  return Response.json({ places }, { headers: { "Cache-Control": "private, max-age=600" } });
});
