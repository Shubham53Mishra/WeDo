import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { firebaseAuth } from '@/lib/firebase';

/**
 * Image hosting via Cloudinary.
 *
 * Uploads go straight from the phone to Cloudinary, but every upload/delete is signed by the
 * WeDo image API (a small Vercel function) which verifies the user's Firebase ID token and holds
 * the Cloudinary API secret. The secret never ships in the app.
 */

export type ImageKind = 'avatar' | 'task' | 'note';
export type ImageSource = 'camera' | 'library';

export interface UploadedImage {
  url: string;
  publicId: string;
}

export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

const API_URL = (process.env.EXPO_PUBLIC_IMAGE_API_URL ?? '').replace(/\/+$/, '');
export const isImageApiConfigured = API_URL.length > 0;

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.72;

/* --------------------------------- Picking -------------------------------- */

/** Opens the camera or gallery. Returns null when the user cancels. */
export async function pickImage(source: ImageSource, aspect?: [number, number]): Promise<PickedImage | null> {
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error(
      source === 'camera'
        ? 'Camera permission is needed to take a photo. You can enable it in your phone settings.'
        : 'Photo library permission is needed to choose an image. You can enable it in your phone settings.',
    );
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: !!aspect,
    aspect,
    quality: 1,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  const a = result.assets[0];
  return { uri: a.uri, width: a.width, height: a.height };
}

/** Downscales to at most 1600px on the long side and re-encodes as JPEG to keep Cloudinary usage low. */
async function compress(img: PickedImage): Promise<string> {
  const ctx = ImageManipulator.manipulate(img.uri);
  const longSide = Math.max(img.width, img.height);
  if (longSide > MAX_DIMENSION) {
    ctx.resize(img.width >= img.height ? { width: MAX_DIMENSION } : { height: MAX_DIMENSION });
  }
  const ref = await ctx.renderAsync();
  const saved = await ref.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  return saved.uri;
}

/* ------------------------------- Image API -------------------------------- */

async function callApi<T>(path: string, body: unknown): Promise<T> {
  if (!isImageApiConfigured) throw new Error('Image uploads are not configured (EXPO_PUBLIC_IMAGE_API_URL).');
  const user = firebaseAuth().currentUser;
  if (!user) throw new Error('Please log in again.');
  const token = await user.getIdToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new Error('Could not reach the image service. Check your internet connection.');
  }
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || `Image service error (${res.status}).`);
  return json;
}

interface UploadSignature {
  cloudName: string;
  apiKey: string;
  publicId: string;
  timestamp: number;
  uploadPreset: string;
  signature: string;
}

/**
 * Compresses and uploads an image to Cloudinary.
 * `onProgress` receives values from 0 to 1.
 */
export async function uploadImage(
  img: PickedImage,
  kind: ImageKind,
  onProgress?: (p: number) => void,
): Promise<UploadedImage> {
  onProgress?.(0);
  const [fileUri, sig] = await Promise.all([compress(img), callApi<UploadSignature>('/api/sign-upload', { kind })]);

  return new Promise<UploadedImage>((resolve, reject) => {
    const form = new FormData();
    // React Native's FormData accepts { uri, name, type } file descriptors.
    form.append('file', { uri: fileUri, name: 'upload.jpg', type: 'image/jpeg' } as unknown as Blob);
    form.append('api_key', sig.apiKey);
    form.append('timestamp', String(sig.timestamp));
    form.append('signature', sig.signature);
    form.append('public_id', sig.publicId);
    form.append('upload_preset', sig.uploadPreset);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress?.(Math.min(0.99, e.loaded / e.total));
    };
    xhr.onload = () => {
      let json: { secure_url?: string; public_id?: string; error?: { message?: string } } = {};
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300 && json.secure_url && json.public_id) {
        onProgress?.(1);
        resolve({ url: json.secure_url, publicId: json.public_id });
      } else {
        reject(new Error(json.error?.message ? `Upload failed: ${json.error.message}` : `Upload failed (${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your internet connection.'));
    xhr.ontimeout = () => reject(new Error('Upload timed out. Please try again.'));
    xhr.timeout = 120000;
    xhr.send(form);
  });
}

/** Deletes one of the current user's images from Cloudinary. */
export async function deleteImage(publicId: string | null | undefined) {
  if (!publicId) return;
  await callApi('/api/delete-image', { publicId });
}

/** Best-effort delete that never throws (used when replacing/removing images). */
export const deleteImageQuietly = (publicId: string | null | undefined) =>
  deleteImage(publicId).catch((e) => console.warn('Cloudinary delete failed', e));

/** Deletes every image the current user has uploaded (account deletion). */
export const deleteAllMyImages = () => callApi<{ deleted: number }>('/api/delete-all', {});

/**
 * Builds a resized delivery URL (e.g. thumbnails) so lists don't download full-size images.
 * Cloudinary URLs look like https://res.cloudinary.com/<cloud>/image/upload/v123/<public_id>.jpg
 */
export function cldThumb(url: string | null | undefined, w: number, h: number = w) {
  if (!url) return null;
  if (!url.includes('/image/upload/')) return url;
  return url.replace('/image/upload/', `/image/upload/c_fill,g_auto,w_${w},h_${h},q_auto,f_auto/`);
}
