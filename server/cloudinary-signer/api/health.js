/** GET /api/health: reports which settings are present (never their values). */
export default function health(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const has = (k) => Boolean(process.env[k]);
  res.status(200).json({
    ok: true,
    configured: {
      FIREBASE_PROJECT_ID: has('FIREBASE_PROJECT_ID'),
      CLOUDINARY_CLOUD_NAME: has('CLOUDINARY_CLOUD_NAME'),
      CLOUDINARY_UPLOAD_PRESET: has('CLOUDINARY_UPLOAD_PRESET'),
      CLOUDINARY_API_KEY: has('CLOUDINARY_API_KEY'),
      CLOUDINARY_API_SECRET: has('CLOUDINARY_API_SECRET'),
    },
  });
}
