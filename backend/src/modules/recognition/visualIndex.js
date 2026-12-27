import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { INDEX_MODEL, normalizeVector } from './visualModel.js';

export const visualIndexPath = path.resolve(process.env.RECOGNITION_INDEX_PATH || 'recognition-index.json');
let cached;
let checkedAt = 0;

export function parseVisualIndex(text) {
  const index = JSON.parse(text);
  if (index?.model !== INDEX_MODEL || !Array.isArray(index.entries)) {
    throw new Error('Unsupported artwork image index');
  }
  const entries = new Map();
  for (const item of index.entries) {
    if (!Number.isSafeInteger(item?.id) || typeof item.imageUrl !== 'string' || !item.imageUrl) continue;
    const vector = normalizeVector(item.vector);
    if (vector) entries.set(item.id, { id: item.id, imageUrl: item.imageUrl, vector });
  }
  return [...entries.values()];
}

export async function loadVisualIndex() {
  if (Date.now() - checkedAt < 5_000) return cached?.entries || [];
  try {
    const file = await stat(visualIndexPath);
    const version = `${file.ino}:${file.mtimeMs}:${file.size}`;
    if (cached?.version !== version) {
      cached = { version, entries: parseVisualIndex(await readFile(visualIndexPath, 'utf8')) };
    }
  } catch (error) {
    cached = undefined;
    if (error.code !== 'ENOENT') console.warn('Artwork image index unavailable:', error.message);
  } finally {
    checkedAt = Date.now();
  }
  return cached?.entries || [];
}

export function rankVisualMatches(embedding, entries, limit = 24) {
  const nearest = [];
  for (const entry of entries) {
    let score = 0;
    for (let index = 0; index < embedding.length; index++) score += embedding[index] * entry.vector[index];
    if (score > 0) nearest.push({ id: entry.id, imageUrl: entry.imageUrl, score });
  }
  return nearest.sort((a, b) => b.score - a.score || a.id - b.id).slice(0, limit);
}
