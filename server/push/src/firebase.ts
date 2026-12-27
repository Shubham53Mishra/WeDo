import { cert, initializeApp, type App } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';

let app: App | undefined;

/** The Admin SDK, kept between calls while the server stays warm. The key only exists on the server. */
export function firebase(): { db: Firestore; messaging: Messaging } {
  if (!app) {
    const key = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!key) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set');
    app = initializeApp({ credential: cert(JSON.parse(key)) });
  }
  return { db: getFirestore(app), messaging: getMessaging(app) };
}
