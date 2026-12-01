import { readFile } from "node:fs/promises";
import path from "node:path";
import { LOCAL_UPLOAD_NAME, uploadDir } from "@/server/uploads/images";

const TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };

/**
 * Serves images uploaded without Cloudinary. Public URL is /uploads/<name>
 * (src/proxy.ts rewrites it here). Only names this app generated are served.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!LOCAL_UPLOAD_NAME.test(name)) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(/*turbopackIgnore: true*/ uploadDir(), name));
    return new Response(new Uint8Array(data), {
      headers: {
        "content-type": TYPES[name.split(".").pop()!],
        "cache-control": "public, max-age=31536000, immutable",
        "x-content-type-options": "nosniff",
        "content-security-policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
