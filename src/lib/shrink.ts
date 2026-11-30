/** Pictures pasted into an email are scaled to at most this many pixels on the longer side. */
export const MAX_SIDE = 2000;

/** Photos (re-encoded as JPEG) and PNGs (screenshots) this big get smaller; GIFs stay as they are (animations). */
export function worthShrinking(file: Blob) {
  return /^image\/(jpeg|webp|heic|heif|png)$/.test(file.type) && file.size >= 800_000;
}

export function shrinkTarget(width: number, height: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export interface ShrinkRequest {
  file: Blob;
}

/** `blob` is null when the browser can't decode the picture (HEIC outside Safari). */
export interface ShrinkResponse {
  blob: Blob | null;
}
