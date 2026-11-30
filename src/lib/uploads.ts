import { tk } from "./i18n";
import { ApiError } from "./live";
import { shrinkTarget, worthShrinking, type ShrinkRequest, type ShrinkResponse } from "./shrink";
import type { DraftAttachment } from "./types";

/** Matches the server: a web function takes at most 4.5 MB per request. */
const CHUNK = 3 * 1024 * 1024;
export const MAX_ATTACHMENTS_BYTES = 25 * 1024 * 1024;

async function sendChunk(method: "POST" | "PATCH", url: string, body: Blob) {
  let res: Response;
  try {
    res = await fetch(url, { method, body, credentials: "same-origin", headers: { "content-type": "application/octet-stream" } });
  } catch {
    throw new ApiError(tk("You're offline. We'll try again when you're back."), 0, "offline");
  }
  const data = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(data?.error ?? tk("Something went wrong"), res.status, data?.code);
  return data;
}

/**
 * Uploads a file to a draft in 3 MB chunks. The draft must already exist on the server.
 * `onProgress` gets 0…1 after each chunk.
 */
export async function uploadAttachment(
  draftId: string,
  file: Blob,
  opts: { name: string; inline?: boolean; onProgress?: (fraction: number) => void },
): Promise<DraftAttachment> {
  const base = `/api/drafts/${encodeURIComponent(draftId)}/attachments`;
  const q = new URLSearchParams({ name: opts.name, mime: file.type || "application/octet-stream", size: String(file.size), ...(opts.inline ? { inline: "1" } : {}) });
  const first: DraftAttachment = await sendChunk("POST", `${base}?${q}`, file.slice(0, CHUNK));
  opts.onProgress?.(Math.min(1, CHUNK / file.size));
  for (let offset = CHUNK; offset < file.size; offset += CHUNK) {
    await sendChunk("PATCH", `${base}/${first.id}?offset=${offset}`, file.slice(offset, offset + CHUNK));
    opts.onProgress?.(Math.min(1, (offset + CHUNK) / file.size));
  }
  return first;
}

export async function deleteAttachment(draftId: string, attachmentId: string) {
  await fetch(`/api/drafts/${encodeURIComponent(draftId)}/attachments/${encodeURIComponent(attachmentId)}`, { method: "DELETE", credentials: "same-origin" });
}

export const attachmentPreviewUrl = (draftId: string, attachmentId: string) => `/api/drafts/${draftId}/attachments/${attachmentId}`;

/**
 * Pictures pasted into an email are scaled to at most 2000 px: a phone photo goes from ~4 MB to a few
 * hundred kB (re-encoded as JPEG), a Retina screenshot from ~10 MB to a fraction (it stays a PNG, so
 * text stays sharp). GIFs (animations) stay as they are, and so does anything the browser can't decode
 * (HEIC outside Safari). The work happens in a worker where the browser can, so typing doesn't stop.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!worthShrinking(file)) return file;
  const blob = await (canShrinkInWorker() ? shrinkInWorker(file) : shrinkHere(file)).catch(() => null);
  if (!blob || blob.size >= file.size) return file;
  const ext = blob.type === "image/png" ? ".png" : ".jpg";
  return new File([blob], file.name.replace(/\.\w+$/, "") + ext, { type: blob.type });
}

const canShrinkInWorker = () =>
  typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && "convertToBlob" in OffscreenCanvas.prototype;

function shrinkInWorker(file: Blob) {
  return new Promise<Blob | null>((resolve, reject) => {
    const worker = new Worker(new URL("./shrink-worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<ShrinkResponse>) => {
      worker.terminate();
      resolve(event.data.blob);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message));
    };
    worker.postMessage({ file } satisfies ShrinkRequest);
  });
}

/** Older browsers without OffscreenCanvas: the same on the page (it stalls for a moment). */
async function shrinkHere(file: Blob): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = shrinkTarget(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
}

export function formatSize(bytes: number, locale: string) {
  return bytes > 1e6
    ? `${(bytes / 1e6).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`
    : `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}
