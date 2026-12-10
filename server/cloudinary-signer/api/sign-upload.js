import { randomUUID } from 'node:crypto';
import { cloudinarySignature, env, handler, HttpError, requireUser, userPrefix } from '../lib/common.js';

const KINDS = new Set(['avatar', 'task', 'note']);

/**
 * POST /api/sign-upload   body: { kind: 'avatar' | 'task' | 'note' }
 * Returns the parameters for one signed upload into the caller's own folder.
 * The client uploads the file directly to Cloudinary with these exact values.
 */
export default handler('POST', async (req, body) => {
  const uid = await requireUser(req);
  const kind = body.kind;
  if (!KINDS.has(kind)) throw new HttpError(400, 'Invalid image kind.');

  const apiSecret = env('CLOUDINARY_API_SECRET');
  const params = {
    public_id: `${userPrefix(uid)}${kind}/${randomUUID()}`,
    timestamp: Math.floor(Date.now() / 1000),
    upload_preset: env('CLOUDINARY_UPLOAD_PRESET'),
  };
  return {
    cloudName: env('CLOUDINARY_CLOUD_NAME'),
    apiKey: env('CLOUDINARY_API_KEY'),
    publicId: params.public_id,
    timestamp: params.timestamp,
    uploadPreset: params.upload_preset,
    signature: cloudinarySignature(params, apiSecret),
  };
});
