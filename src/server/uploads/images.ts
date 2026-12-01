import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AppError } from "../errors";

/**
 * Image uploads: checked on the server (real file signature, not the browser's
 * claimed type; size limit), then stored on Cloudinary with a signed upload.
 */
const signatures: { type: string; ext: string; test: (b: Uint8Array) => boolean }[] = [
  { type: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  {
    type: "image/webp",
    ext: "webp",
    test: (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  },
  {
    type: "image/avif",
    ext: "avif",
    test: (b) => String.fromCharCode(...b.slice(4, 12)) === "ftypavif" || String.fromCharCode(...b.slice(4, 12)) === "ftypavis",
  },
];

/** Returns the detected type, or throws. SVG is refused (it can carry scripts). */
export function checkImage(bytes: Uint8Array, maxBytes: number) {
  if (bytes.byteLength === 0) throw new AppError("empty_file", "The file is empty", 400);
  if (bytes.byteLength > maxBytes) throw new AppError("too_large", `Images must be under ${Math.round(maxBytes / 1024 / 1024)} MB`, 413);
  const match = signatures.find((s) => s.test(bytes));
  if (!match) throw new AppError("bad_type", "Only JPEG, PNG, WebP or AVIF images are allowed", 415);
  return match;
}

export function cloudinaryConfigured() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);
}

/**
 * Reads one image from multipart field `file`, checks its real type and size, then stores it:
 * on Cloudinary when configured, otherwise on this server (UPLOAD_DIR, served at /uploads/<name>).
 */
export async function uploadImageFromRequest(req: Request, opts: { folder: string; maxBytes: number }) {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > opts.maxBytes + 64 * 1024) throw new AppError("too_large", "File is too large", 413);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") throw new AppError("no_file", "Send the image as form field `file`", 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = checkImage(bytes, opts.maxBytes);
  if (cloudinaryConfigured()) return uploadToCloudinary(bytes, kind.type, opts.folder);
  return saveLocally(bytes, kind.ext, kind.type);
}

/** Where local uploads live. Outside public/ because `next start` only serves files present at build time. */
export function uploadDir() {
  return path.resolve(/*turbopackIgnore: true*/ process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".data", "uploads"));
}

export const LOCAL_UPLOAD_NAME = /^[a-f0-9]{32}\.(jpg|png|webp|avif)$/;

async function saveLocally(bytes: Uint8Array, ext: string, type: string) {
  const name = `${randomBytes(16).toString("hex")}.${ext}`;
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(/*turbopackIgnore: true*/ uploadDir(), name), bytes, { flag: "wx" });
  const size = imageSize(bytes, type);
  return { url: `/uploads/${name}`, publicId: name, width: size?.width ?? null, height: size?.height ?? null, bytes: bytes.byteLength, format: ext };
}

/** Width and height from the file header (PNG, JPEG, WebP, AVIF). */
export function imageSize(b: Uint8Array, type: string): { width: number; height: number } | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    if (type === "image/png") return { width: dv.getUint32(16), height: dv.getUint32(20) };
    if (type === "image/jpeg") {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xff) return null;
        const marker = b[i + 1];
        const len = dv.getUint16(i + 2);
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: dv.getUint16(i + 5), width: dv.getUint16(i + 7) };
        i += 2 + len;
      }
      return null;
    }
    if (type === "image/webp") {
      const chunk = String.fromCharCode(...b.slice(12, 16));
      if (chunk === "VP8X") return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
      if (chunk === "VP8L") {
        const bits = dv.getUint32(21, true);
        return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
      }
      if (chunk === "VP8 ") return { width: dv.getUint16(26, true) & 0x3fff, height: dv.getUint16(28, true) & 0x3fff };
      return null;
    }
    if (type === "image/avif") {
      for (let i = 0; i + 20 < b.length && i < 4096; i++) {
        if (b[i] === 0x69 && b[i + 1] === 0x73 && b[i + 2] === 0x70 && b[i + 3] === 0x65) return { width: dv.getUint32(i + 8), height: dv.getUint32(i + 12) };
      }
    }
  } catch {
    /* truncated header */
  }
  return null;
}

export async function uploadToCloudinary(bytes: Uint8Array, type: string, folder: string) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME!;
  const apiKey = process.env.CLOUDINARY_API_KEY!;
  const secret = process.env.CLOUDINARY_API_SECRET!;
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const params: Record<string, string> = { folder, timestamp };
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  const signature = createHash("sha1")
    .update(toSign + secret)
    .digest("hex");
  const body = new FormData();
  body.set("file", new Blob([bytes as BlobPart], { type }));
  body.set("api_key", apiKey);
  body.set("timestamp", timestamp);
  body.set("folder", folder);
  body.set("signature", signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/image/upload`, { method: "POST", body, cache: "no-store" });
  if (!res.ok) {
    console.error("[upload] cloudinary failed", res.status, await res.text().catch(() => ""));
    throw new AppError("upload_failed", "Upload failed. Please try again.", 502);
  }
  const data = (await res.json()) as { secure_url: string; public_id: string; width: number; height: number; bytes: number; format: string };
  return { url: data.secure_url, publicId: data.public_id, width: data.width, height: data.height, bytes: data.bytes, format: data.format };
}
