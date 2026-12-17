// Stand-in for src/lib/firebase.ts: the test chooses which user's emulator connection the app code uses.
let db = null;
export const firestore = () => {
  if (!db) throw new Error('no test user selected');
  return db;
};
export const useDb = (d) => {
  db = d;
};
export const firebaseAuth = () => null;
export const isFirebaseConfigured = true;
export const missingFirebaseKeys = [];
