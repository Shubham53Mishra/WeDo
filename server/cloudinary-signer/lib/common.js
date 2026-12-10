import { createHash } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';

// Google's public keys for Firebase Auth ID tokens. No Firebase secret is needed to verify them.
const JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function env(name) {
  const v = process.env[name];
  if (!v) throw new HttpError(500, `Server is missing the ${name} environment variable.`);
  return v;
}

/** Verifies the Firebase ID token in the Authorization header and returns the user's uid. */
export async function requireUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Missing Firebase ID token.');
  const projectId = env('FIREBASE_PROJECT_ID');
  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ['RS256'],
    });
    if (typeof payload.sub !== 'string' || !payload.sub) throw new Error('no sub');
    return payload.sub;
  } catch {
    throw new HttpError(401, 'Invalid or expired Firebase ID token.');
  }
}

/** Cloudinary request signature: sha1 of sorted "k=v" pairs joined by "&", followed by the API secret. */
export function cloudinarySignature(params, apiSecret) {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('sha1').update(toSign + apiSecret).digest('hex');
}

export const userPrefix = (uid) => `wedo/users/${uid}/`;

/** Wraps a handler with method checking, JSON errors and no-store caching. */
export function handler(method, fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== method) {
      res.setHeader('Allow', method);
      return res.status(405).json({ error: 'Method not allowed' });
    }
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const result = await fn(req, body);
      return res.status(200).json(result);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      return res.status(status).json({ error: e instanceof HttpError ? e.message : 'Internal error' });
    }
  };
}
