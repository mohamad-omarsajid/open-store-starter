import { requireCustomer } from "@/server/auth/session";
import { handle, json, requireDatabase } from "@/server/http";
import { enforce } from "@/server/security/rate-limit";
import { uploadImageFromRequest } from "@/server/uploads/images";

/** Review photos from customers: multipart field `file`, images only, max 3 MB. */
export const POST = handle(async (req) => {
  requireDatabase();
  const { user } = await requireCustomer(req.headers);
  await enforce(req, "review", `upload:${user.id}`);
  const image = await uploadImageFromRequest(req, { folder: "reviews", maxBytes: 3 * 1024 * 1024 });
  return json({ url: image.url, width: image.width, height: image.height }, { status: 201 });
});
