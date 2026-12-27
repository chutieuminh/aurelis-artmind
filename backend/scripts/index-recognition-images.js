import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeVisualEmbedding, INDEX_MODEL, prepareVisualPixels } from '../src/modules/recognition/visualModel.js';
import { parseVisualIndex, visualIndexPath } from '../src/modules/recognition/visualIndex.js';

const options = process.argv.slice(2);
if (options.some(option => !['--demo', '--rebuild', '--use-demo-mirrors'].includes(option))) {
  throw new Error('Usage: npm run recognition:index -- [--demo] [--rebuild] [--use-demo-mirrors]');
}
const demo = options.includes('--demo');
const useMirrors = !demo && options.includes('--use-demo-mirrors');
const output = demo ? path.resolve('recognition-demo-index.json') : visualIndexPath;
const maxBytes = 12 * 1024 * 1024;
const allowedHosts = new Set([
  'res.cloudinary.com', 'upload.wikimedia.org', 'images.unsplash.com', 'images.pexels.com',
  ...(process.env.RECOGNITION_IMAGE_HOSTS || '').split(',').map(host => host.trim().toLowerCase()).filter(Boolean),
]);
const publicDir = fileURLToPath(new URL('../../frontend/public/', import.meta.url));
const uploadsDir = path.resolve('uploads');
const sourcePath = /^\/(uploads|demo-images)\/([\w.-]+\.(?:png|jpe?g|webp|avif))$/i;
const demoCatalogue = new URL('../../frontend/src/demo/catalogue.json', import.meta.url);

async function readArtwork(source) {
  const url = new URL(source, 'http://local.invalid');
  const local = sourcePath.exec(decodeURIComponent(url.pathname));
  if (local && (url.hostname === 'local.invalid' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    const [, folder, filename] = local;
    const file = folder === 'uploads' ? path.join(uploadsDir, filename) : path.join(publicDir, folder, filename);
    if ((await stat(file)).size > maxBytes) throw new Error('Image is too large to index');
    return readFile(file);
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowedHosts.has(url.hostname)) {
    throw new Error('Image host is outside RECOGNITION_IMAGE_HOSTS');
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000), redirect: 'error' });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/') || !response.body) {
    await response.body?.cancel();
    throw new Error('Image could not be downloaded');
  }
  const reader = response.body.getReader();
  const pieces = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error('Image is too large to index');
      pieces.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(pieces, size);
}

async function artworkPixels(painting, mirror) {
  let failure;
  const sources = [...new Set([painting.imageUrl, painting.thumbnailUrl].filter(Boolean))];
  for (const source of sources) {
    try {
      return { pixels: await prepareVisualPixels(await readArtwork(source)), mirrored: false };
    } catch (error) {
      failure = error;
    }
  }
  if (mirror) return { pixels: await prepareVisualPixels(await readArtwork(mirror)), mirrored: true };
  throw failure || new Error('Artwork has no image source');
}

async function publicPaintings() {
  if (demo) {
    const data = JSON.parse(await readFile(demoCatalogue, 'utf8'));
    return data.paintings;
  }
  const { db } = await import('../src/config/database.js');
  try {
    return await db.painting.findMany({
      where: { OR: [{ uploadedById: null }, { featured: true }] },
      orderBy: { id: 'asc' },
      select: { id: true, slug: true, title: true, imageUrl: true, thumbnailUrl: true },
    });
  } finally {
    await db.$disconnect();
  }
}

const paintings = await publicPaintings();
const mirrors = useMirrors ? new Map(
  JSON.parse(await readFile(demoCatalogue, 'utf8')).paintings.map(painting => [painting.id, painting]),
) : new Map();
let prior = [];
try {
  prior = parseVisualIndex(await readFile(output, 'utf8'));
} catch (error) {
  if (error.code !== 'ENOENT') console.warn('Rebuilding the existing artwork image index.');
}
const cached = new Map(prior.map(item => [item.id, item]));
const entries = [];
let reused = 0;
let skipped = 0;
let mirrored = 0;
const started = performance.now();
for (const painting of paintings) {
  const existing = cached.get(painting.id);
  if (!options.includes('--rebuild') && existing?.imageUrl === painting.imageUrl) {
    entries.push({ ...existing, vector: Array.from(existing.vector) });
    reused++;
    continue;
  }
  const mirror = mirrors.get(painting.id);
  const sourceMatches = !mirror?.imageUrlOriginal || mirror.imageUrlOriginal === painting.imageUrl;
  const unchanged = !existing || existing.imageUrl === painting.imageUrl;
  const mirrorPath = unchanged && sourceMatches && mirror?.slug === painting.slug
    && mirror?.title === painting.title && mirror?.imageUrl?.startsWith('/demo-images/') ? mirror.imageUrl : null;
  let prepared;
  try {
    prepared = await artworkPixels(painting, mirrorPath);
  } catch (error) {
    skipped++;
    console.warn(`Artwork ${painting.id} was skipped: ${error.message}`);
    continue;
  }
  if (prepared.mirrored) mirrored++;
  const vector = await computeVisualEmbedding(prepared.pixels, { localOnly: false });
  entries.push({ id: painting.id, imageUrl: painting.imageUrl, vector: Array.from(vector) });
}
if (paintings.length && !entries.length) throw new Error('No artworks could be indexed. Existing index was preserved.');
await mkdir(path.dirname(output), { recursive: true });
const temporary = `${output}.${randomUUID()}.tmp`;
try {
  await writeFile(temporary, JSON.stringify({ model: INDEX_MODEL, entries }));
  await rename(temporary, output);
} finally {
  await rm(temporary, { force: true });
}
const seconds = ((performance.now() - started) / 1000).toFixed(1);
console.log(`CLIP index: ${entries.length}/${paintings.length} artworks (${reused} reused, ${mirrored} local mirrors, ${skipped} skipped) in ${seconds}s.`);
console.log(`Peak RSS: ${Math.round(process.resourceUsage().maxRSS / 1024)} MiB. Index: ${path.basename(output)}`);
if (skipped) process.exitCode = 1;
