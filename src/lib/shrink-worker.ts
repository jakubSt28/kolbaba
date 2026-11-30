/// <reference lib="webworker" />
import { shrinkTarget, type ShrinkRequest, type ShrinkResponse } from "./shrink";

/**
 * Scales a picture down off the main thread (see shrinkPhoto in uploads.ts): decoding and re-encoding a
 * phone photo took a quarter of a second, and the whole app stood still meanwhile.
 */
self.onmessage = async (event: MessageEvent<ShrinkRequest>) => {
  const { file } = event.data;
  let reply: ShrinkResponse;
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = shrinkTarget(bitmap.width, bitmap.height);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    reply = { blob: await encode(canvas, ctx, file.type) };
  } catch {
    reply = { blob: null };
  }
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(reply);
};

async function encode(canvas: OffscreenCanvas, ctx: OffscreenCanvasRenderingContext2D, type: string) {
  if (type !== "image/png") return canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
  // A screenshot stays a PNG: text stays sharp. A photo saved as PNG (copying a picture from a web page
  // gives one) becomes a JPEG: as a JPEG it's ~20× smaller, a screenshot only ~3×.
  const png = await canvas.convertToBlob({ type: "image/png" });
  if (png.size < 1_000_000 || !opaque(ctx, canvas.width, canvas.height)) return png;
  const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
  return jpeg.size * 5 <= png.size ? jpeg : png;
}

function opaque(ctx: OffscreenCanvasRenderingContext2D, width: number, height: number) {
  const { data } = ctx.getImageData(0, 0, width, height);
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return false;
  return true;
}
