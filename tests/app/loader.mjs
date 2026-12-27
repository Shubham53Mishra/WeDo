// Lets Node run the app's own TypeScript services against the emulator, unchanged:
// '@/…' paths go to src/, types are stripped, and the two modules that need a phone
// (the Firebase app setup and the Cloudinary image API) are replaced by small stand-ins.
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, '..', '..', 'src');
const STUBS = {
  '@/lib/firebase': path.join(here, 'stubs', 'firebase.mjs'),
  [path.join(src, 'services', 'images')]: path.join(here, 'stubs', 'images.mjs'),
};
const PHONE = path.join(here, 'stubs', 'phone.mjs');
for (const name of ['expo-notifications', 'react-native', '@react-native-async-storage/async-storage', path.join(src, 'services', 'push')]) STUBS[name] = PHONE;
const asTs = (p) => ['.ts', '.tsx', '/index.ts'].map((e) => p + e).find(existsSync);

export async function resolve(spec, context, next) {
  if (STUBS[spec]) return { url: pathToFileURL(STUBS[spec]).href, shortCircuit: true };
  let file = null;
  if (spec.startsWith('@/')) file = path.join(src, spec.slice(2));
  else if (spec.startsWith('.') && context.parentURL?.endsWith('.ts')) file = path.join(path.dirname(fileURLToPath(context.parentURL)), spec);
  if (file) {
    if (STUBS[file]) return { url: pathToFileURL(STUBS[file]).href, shortCircuit: true };
    const ts = asTs(file);
    if (ts) return { url: pathToFileURL(ts).href, shortCircuit: true };
  }
  // Packages the app imports resolve from tests/node_modules, so they share one Firestore with the test.
  if (context.parentURL?.startsWith(pathToFileURL(src).href)) {
    return next(spec, { ...context, parentURL: pathToFileURL(path.join(here, 'flows.mjs')).href });
  }
  return next(spec, context);
}

export async function load(url, context, next) {
  if (url.endsWith('.ts')) {
    const code = stripTypeScriptTypes(await readFile(fileURLToPath(url), 'utf8'));
    return { format: 'module', source: code, shortCircuit: true };
  }
  return next(url, context);
}
