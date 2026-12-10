import { deleteImageQuietly, uploadImage, type ImageKind, type PickedImage } from './images';

/**
 * The image currently shown in a form: an already-uploaded image, a freshly picked local image
 * (uploaded on save), or nothing.
 */
export type DraftImage =
  | { kind: 'remote'; url: string; publicId: string }
  | { kind: 'local'; picked: PickedImage }
  | null;

export const draftFrom = (url: string | null | undefined, publicId: string | null | undefined): DraftImage =>
  url && publicId ? { kind: 'remote', url, publicId } : null;

export const draftUri = (d: DraftImage) => (d ? (d.kind === 'remote' ? d.url : d.picked.uri) : null);

/**
 * Saves a document that owns an image, keeping Cloudinary and Firestore in sync:
 * 1. uploads a newly picked image (reporting progress),
 * 2. runs `write` with the resulting url/publicId,
 * 3. deletes the previous image if it was replaced or removed,
 * and removes the new upload again if the Firestore write fails.
 */
export async function saveWithImage<T>(
  draft: DraftImage,
  previousPublicId: string | null | undefined,
  kind: ImageKind,
  write: (image: { imageUrl: string | null; imagePublicId: string | null }) => Promise<T>,
  onProgress?: (p: number | null) => void,
): Promise<T> {
  let image = { imageUrl: null as string | null, imagePublicId: null as string | null };
  let uploaded: string | null = null;
  if (draft?.kind === 'remote') image = { imageUrl: draft.url, imagePublicId: draft.publicId };
  if (draft?.kind === 'local') {
    try {
      const res = await uploadImage(draft.picked, kind, onProgress ?? undefined);
      image = { imageUrl: res.url, imagePublicId: res.publicId };
      uploaded = res.publicId;
    } finally {
      onProgress?.(null);
    }
  }
  let result: T;
  try {
    result = await write(image);
  } catch (e) {
    if (uploaded) deleteImageQuietly(uploaded);
    throw e;
  }
  if (previousPublicId && previousPublicId !== image.imagePublicId) deleteImageQuietly(previousPublicId);
  return result;
}
