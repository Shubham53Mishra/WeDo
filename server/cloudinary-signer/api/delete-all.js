import { env, handler, HttpError, requireUser, userPrefix } from '../lib/common.js';

/**
 * POST /api/delete-all
 * Deletes every image under the caller's folder (used when an account is deleted).
 */
export default handler('POST', async (req) => {
  const uid = await requireUser(req);
  const cloud = env('CLOUDINARY_CLOUD_NAME');
  const auth = Buffer.from(`${env('CLOUDINARY_API_KEY')}:${env('CLOUDINARY_API_SECRET')}`).toString('base64');

  let deleted = 0;
  // The Admin API deletes up to 1000 assets per call and reports `partial` while more remain.
  for (let i = 0; i < 10; i++) {
    const url = new URL(`https://api.cloudinary.com/v1_1/${cloud}/resources/image/upload`);
    url.searchParams.set('prefix', userPrefix(uid));
    url.searchParams.set('invalidate', 'true');
    const r = await fetch(url, { method: 'DELETE', headers: { Authorization: `Basic ${auth}` } });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw new HttpError(502, json?.error?.message || 'Cloudinary bulk delete failed.');
    deleted += Object.keys(json.deleted || {}).length;
    if (!json.partial) break;
  }
  return { deleted };
});
