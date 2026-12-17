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
import { doc, getDoc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { firebaseAuth, firestore } from '@/lib/firebase';
import type { ThemeMode, UserProfile } from '@/types';
import { closeAccount } from './accountClosing';
import { deleteAllMyImages, deleteImageQuietly, uploadImage, type PickedImage } from './images';

const profileRef = (uid: string) => doc(firestore(), 'users', uid);

/** Set while an account is being created, so ensureProfile doesn't write the same document at the same time. */
let pendingSignUp: Promise<unknown> | null = null;

export async function signUp(name: string, email: string, password: string) {
  const creation = createAccount(name, email, password);
  pendingSignUp = creation.catch(() => undefined);
  try {
    return await creation;
  } finally {
    pendingSignUp = null;
  }
}

async function createAccount(name: string, email: string, password: string) {
  const cred = await createUserWithEmailAndPassword(firebaseAuth(), email.trim(), password);
  await updateProfile(cred.user, { displayName: name.trim() });
  await setDoc(profileRef(cred.user.uid), {
    name: name.trim(),
    email: cred.user.email,
    photoURL: null,
    photoPublicId: null,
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
  await pendingSignUp;
  const snap = await getDoc(profileRef(user.uid));
  if (!snap.exists()) {
    await setDoc(profileRef(user.uid), {
      name: (user.displayName || user.email?.split('@')[0] || 'Friend').slice(0, 80),
      email: user.email,
      photoURL: null,
      photoPublicId: null,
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
        photoPublicId: d.photoPublicId ?? null,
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

/** Uploads a new profile photo to Cloudinary, saves it, then removes the previous one. */
export async function updateAvatar(user: User, image: PickedImage, onProgress?: (p: number) => void) {
  const prev = (await getDoc(profileRef(user.uid))).data()?.photoPublicId as string | undefined;
  const { url, publicId } = await uploadImage(image, 'avatar', onProgress);
  try {
    await updateDoc(profileRef(user.uid), { photoURL: url, photoPublicId: publicId });
  } catch (e) {
    deleteImageQuietly(publicId); // don't leave an orphan if saving failed
    throw e;
  }
  await updateProfile(user, { photoURL: url }).catch(() => undefined);
  if (prev && prev !== publicId) deleteImageQuietly(prev);
  return url;
}

export async function removeAvatar(user: User) {
  const prev = (await getDoc(profileRef(user.uid))).data()?.photoPublicId as string | undefined;
  await updateDoc(profileRef(user.uid), { photoURL: null, photoPublicId: null });
  await updateProfile(user, { photoURL: null }).catch(() => undefined);
  deleteImageQuietly(prev);
}

async function reauthenticate(user: User, currentPassword: string) {
  if (!user.email) throw new Error('This account has no email address.');
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
}

export async function changePassword(user: User, currentPassword: string, newPassword: string) {
  await reauthenticate(user, currentPassword);
  await updatePassword(user, newPassword);
}

/**
 * Deletes the account. Under the account-lock rules the profile becomes a blank closed marker,
 * so another signed-in device can't save again. Safe to retry after any failure.
 */
export async function deleteAccount(user: User, currentPassword: string) {
  await reauthenticate(user, currentPassword);
  await closeAccount(firestore(), user.uid, deleteAllMyImages);
  // Deletion can take a while, so confirm the password again before removing the sign-in.
  await reauthenticate(user, currentPassword);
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
    case 'auth/invalid-login-credentials':
      return 'Incorrect email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/missing-password':
      return 'Please enter your password.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'unavailable':
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection.';
    case 'auth/requires-recent-login':
      return 'Please log in again to complete this action.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in your Firebase project.';
    case 'permission-denied':
      return "You don't have permission to do that.";
    default:
      // Never show raw "Firebase: Error (auth/…)" text.
      if (code.startsWith('auth/')) return 'Something went wrong. Please try again.';
      return (e as Error)?.message ?? 'Something went wrong. Please try again.';
  }
}
