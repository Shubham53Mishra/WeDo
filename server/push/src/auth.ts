import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (s: string) => createHash('sha256').update(s).digest();

/** True when the request carries "Authorization: Bearer <PUSH_SECRET>". Closed when no secret is set. */
export function isAllowed(header: string | null, secret: string | undefined) {
  if (!secret || secret.length < 32) return false;
  return timingSafeEqual(digest(header ?? ''), digest(`Bearer ${secret}`));
}
