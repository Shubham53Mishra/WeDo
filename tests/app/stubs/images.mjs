// Stand-in for src/services/images.ts: records which Cloudinary images the app asked to delete.
export const deleted = [];
export const deleteImageQuietly = (id) => {
  if (id) deleted.push(id);
};
export const deleteAllMyImages = async () => ({ deleted: 0 });
export const uploadImage = async () => {
  throw new Error('no uploads in tests');
};
export const cldThumb = (url) => url ?? null;
