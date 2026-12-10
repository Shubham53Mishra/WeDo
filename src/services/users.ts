import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { deleteDoc, doc, getDoc, getDocs, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { firebaseAuth, firestore } from '@/lib/firebase';
import type { ThemeMode, UserProfile } from '@/types';
import { deleteAllItems, userCollection } from './collections';
import { deleteFile, uploadImage } from './storage';

const profileRef = (uid: string) => doc(firestore(), 'users', uid);

export async function signUp(name: string, email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(firebaseAuth(), email.trim(), password);
  await updateProfile(cred.user, { displayName: name.trim() });
  await setDoc(profileRef(cred.user.uid), {
    name: name.trim(),
    email: cred.user.email,
    photoURL: null,
    photoPath: null,
    theme: 'light',
    createdAt: Date.now(),
  });
  return cred.user;
}

export const signIn = (email: string, password: string) =>
  signInWithEmailAndPassword(firebaseAuth(), email.trim(), password);

export const resetPassword = (email: string) => sendPasswordResetEmail(firebaseAuth(), email.trim());

export const logOut = () => signOut(firebaseAuth());

/** Makes sure a profile document exists (e.g. for accounts created in the console). */
export async function ensureProfile(user: User) {
  const snap = await getDoc(profileRef(user.uid));
  if (!snap.exists()) {
    await setDoc(profileRef(user.uid), {
      name: (user.displayName || user.email?.split('@')[0] || 'Friend').slice(0, 80),
      email: user.email,
      photoURL: user.photoURL ?? null,
      photoPath: null,
      theme: 'light',
      createdAt: Date.now(),
    });
  }
}

export function subscribeProfile(
  uid: string,
  onData: (p: UserProfile | null) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    profileRef(uid),
    (snap) => {
      if (!snap.exists()) return onData(null);
      const d = snap.data();
      onData({
        uid,
        name: d.name ?? '',
        email: d.email ?? '',
        photoURL: d.photoURL ?? null,
        photoPath: d.photoPath ?? null,
        theme: (d.theme as ThemeMode) ?? 'light',
        createdAt: d.createdAt ?? 0,
      });
    },
    onError,
  );
}

export async function updateName(user: User, name: string) {
  await updateProfile(user, { displayName: name.trim() });
  await updateDoc(profileRef(user.uid), { name: name.trim() });
}

export const updateTheme = (uid: string, theme: ThemeMode) => updateDoc(profileRef(uid), { theme });

export async function updateAvatar(user: User, localUri: string) {
  const path = `users/${user.uid}/avatar_${Date.now()}.jpg`;
  const { url } = await uploadImage(localUri, path);
  const prev = (await getDoc(profileRef(user.uid))).data()?.photoPath as string | undefined;
  await updateProfile(user, { photoURL: url });
  await updateDoc(profileRef(user.uid), { photoURL: url, photoPath: path });
  if (prev && prev !== path) await deleteFile(prev).catch(() => undefined);
  return url;
}

async function reauthenticate(user: User, currentPassword: string) {
  if (!user.email) throw new Error('This account has no email address.');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
}

export async function changePassword(user: User, currentPassword: string, newPassword: string) {
  await reauthenticate(user, currentPassword);
  await updatePassword(user, newPassword);
}

export async function deleteAccount(user: User, currentPassword: string) {
  await reauthenticate(user, currentPassword);
  const uid = user.uid;
  const profile = (await getDoc(profileRef(uid))).data();
  for (const name of ['tasks', 'events', 'goals', 'notes', 'feedback'] as const) {
    if (name === 'notes') {
      // Remove note attachments from Storage as well.
      const notes = await getDocs(userCollection(uid, 'notes'));
      await Promise.all(
        notes.docs
          .map((d) => d.data().imagePath as string | undefined)
          .filter((p): p is string => !!p)
          .map((p) => deleteFile(p).catch(() => undefined)),
      );
    }
    await deleteAllItems(uid, name);
  }
  if (profile?.photoPath) await deleteFile(profile.photoPath).catch(() => undefined);
  await deleteDoc(profileRef(uid));
  await deleteUser(user);
}

/** Converts Firebase error codes into friendly messages. */
export function authErrorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection.';
    case 'auth/requires-recent-login':
      return 'Please log in again to complete this action.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in your Firebase project.';
    case 'permission-denied':
      return 'Permission denied. Check your Firestore/Storage security rules.';
    case 'storage/unauthorized':
      return 'Upload denied. Check your Firebase Storage rules.';
    case 'storage/unknown':
    case 'storage/bucket-not-found':
    case 'storage/project-not-found':
    case 'storage/no-default-bucket':
      return "Image uploads aren't available yet: Firebase Storage isn't set up for this project.";
    default:
      return (e as Error)?.message ?? 'Something went wrong. Please try again.';
  }
}
