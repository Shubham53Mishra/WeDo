import * as ImagePicker from 'expo-image-picker';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { firebaseStorage } from '@/lib/firebase';

/** Reads a local file URI into a Blob (XHR is the most reliable way in React Native). */
function uriToBlob(uri: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => resolve(xhr.response as Blob);
    xhr.onerror = () => reject(new Error('Could not read the selected image.'));
    xhr.responseType = 'blob';
    xhr.open('GET', uri, true);
    xhr.send(null);
  });
}

export async function uploadImage(localUri: string, path: string) {
  const blob = await uriToBlob(localUri);
  const fileRef = ref(firebaseStorage(), path);
  await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
  // Release native memory held by the blob.
  (blob as Blob & { close?: () => void }).close?.();
  const url = await getDownloadURL(fileRef);
  return { url, path };
}

export function deleteFile(path: string) {
  return deleteObject(ref(firebaseStorage(), path));
}

/** Opens the photo library and returns the picked image URI, or null if cancelled. */
export async function pickImage(aspect: [number, number] = [1, 1]): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Photo library permission is required to choose an image.');
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.7,
  });
  if (result.canceled || !result.assets?.length) return null;
  return result.assets[0].uri;
}
