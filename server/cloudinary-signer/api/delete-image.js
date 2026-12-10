import { cloudinarySignature, env, handler, HttpError, requireUser, userPrefix } from '../lib/common.js';

/**
 * POST /api/delete-image   body: { publicId }
 * Deletes one image, but only if it belongs to the caller (wedo/users/{uid}/...).
 */
export default handler('POST', async (req, body) => {
  const uid = await requireUser(req);
  const publicId = body.publicId;
  if (typeof publicId !== 'string' || publicId.length > 300 || !publicId.startsWith(userPrefix(uid))) {
    throw new HttpError(403, 'You can only delete your own images.');
  }

  const params = { invalidate: 'true', public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new URLSearchParams({
    ...params,
    timestamp: String(params.timestamp),
    api_key: env('CLOUDINARY_API_KEY'),
    signature: cloudinarySignature(params, env('CLOUDINARY_API_SECRET')),
  });
  const r = await fetch(`https://api.cloudinary.com/v1_1/${env('CLOUDINARY_CLOUD_NAME')}/image/destroy`, {
    method: 'POST',
    body: form,
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, json?.error?.message || 'Cloudinary delete failed.');
  // "not found" is fine: the image is already gone.
  return { result: json.result };
});
