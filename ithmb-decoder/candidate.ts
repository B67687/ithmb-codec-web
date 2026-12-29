// candidate.ts — opt-in recovery previews for files the strict profile path
// refuses. Nothing here is exported automatically: the user must choose a
// candidate first and then explicitly save it.
import { parsePixelHeader } from "./decode-pipeline.js";
import { decode_ithmb } from "./ithmb_wasm.js";
import { PROFILES } from "./profiles.js";

export interface CandidatePreview {
  prefix: number;
  width: number;
  height: number;
  canvas: HTMLCanvasElement;
  kind: "profile" | "jpeg";
  stride: number;
}

function prefixBytes(prefix: number): Uint8Array {
  return new Uint8Array([
    (prefix >>> 24) & 0xff,
    (prefix >>> 16) & 0xff,
    (prefix >>> 8) & 0xff,
    prefix & 0xff,
  ]);
}

function withPrefix(prefix: number, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + payload.length);
  out.set(prefixBytes(prefix), 0);
  out.set(payload, 4);
  return out;
}

function canvasFromResult(
  result: Uint8Array,
): { canvas: HTMLCanvasElement; width: number; height: number } | null {
  try {
    const { width, height, pixels } = parsePixelHeader(result);
    if (!width || !height || width > 4096 || height > 4096) return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const imageData = ctx.createImageData(width, height);
    imageData.data.set(pixels);
    ctx.putImageData(imageData, 0, 0);
    return { canvas, width, height };
  } catch {
    return null;
  }
}

function tryProfile(prefix: number, payload: Uint8Array, stride: number): CandidatePreview | null {
  try {
    const decoded = decode_ithmb(withPrefix(prefix, payload.subarray(0, stride)));
    if (!decoded) return null;
    const made = canvasFromResult(decoded);
    if (!made) return null;
    return {
      prefix,
      width: made.width,
      height: made.height,
      canvas: made.canvas,
      kind: "profile",
      stride,
    };
  } catch {
    return null;
  }
}

function tryJpeg(bytes: Uint8Array): CandidatePreview | null {
  const start = bytes.findIndex((b, i) => b === 0xff && bytes[i + 1] === 0xd8);
  if (start < 0) return null;
  // First EOI after the SOI: the first complete embedded JPEG, not the last
  // one in a file that contains two streams (D17).
  let end = -1;
  for (let i = start + 2; i < bytes.length - 1; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      end = i;
      break;
    }
  }
  if (end <= start) return null;
  try {
    const decoded = decode_ithmb(bytes.subarray(start, end + 2));
    if (!decoded) return null;
    const made = canvasFromResult(decoded);
    if (!made) return null;
    return {
      prefix: 0,
      width: made.width,
      height: made.height,
      canvas: made.canvas,
      kind: "jpeg",
      stride: end - start + 2,
    };
  } catch {
    return null;
  }
}

/**
 * Build a small, ranked set of candidate decodes. This is deliberately
 * heuristic: candidates are previews, never successful decodes. The caller
 * must require an explicit user choice before saving.
 */
export function generateCandidates(bytes: Uint8Array): CandidatePreview[] {
  const bySize = new Map<string, { prefix: number; stride: number; distance: number }>();
  for (const [key, info] of Object.entries(PROFILES)) {
    const prefix = Number(key);
    for (const stride of [info.frameStride, ...(info.alternates ?? [])]) {
      if (!stride || stride > bytes.length + 256) continue;
      if (bytes.length < stride - 256) continue;
      const id = `${prefix}:${stride}`;
      const distance = Math.abs(bytes.length - stride);
      const current = bySize.get(id);
      if (!current || distance < current.distance) bySize.set(id, { prefix, stride, distance });
    }
  }

  const ordered = [...bySize.values()].sort(
    (a, b) => a.distance - b.distance || a.prefix - b.prefix,
  );
  const candidates: CandidatePreview[] = [];
  for (const item of ordered.slice(0, 18)) {
    const preview = tryProfile(item.prefix, bytes, item.stride);
    if (preview) candidates.push(preview);
    if (candidates.length >= 12) break;
  }

  const jpeg = tryJpeg(bytes);
  if (jpeg) candidates.unshift(jpeg);

  return candidates.slice(0, 12);
}
