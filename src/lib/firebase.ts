import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, initializeAuth, type Auth, type Persistence } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

// getReactNativePersistence only exists in the React Native build of @firebase/auth, which Metro
// picks via the "react-native" export condition. Its public TypeScript types point at the web
// build, so we pull it in with a typed require.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { getReactNativePersistence } = require('@firebase/auth') as {
  getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence;
};

/**
 * Firebase web config is read from EXPO_PUBLIC_* environment variables (see .env.example).
 * These values identify the project and are safe to ship in a client app;
 * data is protected by the Firestore / Storage security rules in /firebase.
 */
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const missingFirebaseKeys = Object.entries(firebaseConfig)
  .filter(([, v]) => !v)
  .map(([k]) => k);

export const isFirebaseConfigured = missingFirebaseKeys.length === 0;

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let storage: FirebaseStorage | undefined;

if (isFirebaseConfigured) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  try {
    auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    // Already initialised (e.g. after a Fast Refresh).
    auth = getAuth(app);
  }
  db = getFirestore(app);
  storage = getStorage(app);
}

function required<T>(value: T | undefined, name: string): T {
  if (!value) throw new Error(`Firebase ${name} is not configured. Fill in your .env file.`);
  return value;
}

export const firebaseAuth = () => required(auth, 'Auth');
export const firestore = () => required(db, 'Firestore');
export const firebaseStorage = () => required(storage, 'Storage');
