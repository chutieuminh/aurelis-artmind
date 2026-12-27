import path from 'node:path';
import sharp from 'sharp';

const modelId = 'Xenova/clip-vit-base-patch32';
const revision = 'd15189d7028b43f1d3e65039190477f6af591c2a';
export const VECTOR_SIZE = 512;
export const INDEX_MODEL = `${modelId}@${revision}:q8:letterbox-v1`;
const imageSize = 224;
const background = '#f7f4ee';
let modelPromise;
let textModelPromise;
let visualQueue = Promise.resolve();
let textQueue = Promise.resolve();
const textEmbeddingCache = new Map();
const TEXT_CACHE_MAX = 256;

function enqueueVisual(fn) {
  const run = visualQueue.then(fn, fn);
  visualQueue = run.catch(() => {});
  return run;
}

function enqueueText(fn) {
  const run = textQueue.then(fn, fn);
  textQueue = run.catch(() => {});
  return run;
}

export async function prepareVisualPixels(image) {
  return sharp(image, { limitInputPixels: 24_000_000 })
    .rotate()
    .resize(imageSize, imageSize, { fit: 'contain', background })
    .flatten({ background })
    .toColorspace('srgb')
    .raw()
    .toBuffer();
}

export function normalizeVector(values) {
  if (!values || values.length !== VECTOR_SIZE || !values.every(Number.isFinite)) return null;
  const norm = Math.hypot(...values);
  if (!Number.isFinite(norm) || norm === 0) return null;
  return Float32Array.from(values, value => value / norm);
}

async function loadVisualModel(localOnly) {
  modelPromise ??= (async () => {
    const { AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } = await import('@huggingface/transformers');
    env.cacheDir = path.resolve(process.env.RECOGNITION_MODEL_CACHE_DIR || '.recognition-model-cache');
    const files = { revision, local_files_only: localOnly };
    const processor = await AutoProcessor.from_pretrained(modelId, files);
    const model = await CLIPVisionModelWithProjection.from_pretrained(modelId, {
      ...files, device: 'cpu', dtype: 'q8',
      session_options: { intraOpNumThreads: 2, interOpNumThreads: 1 },
    });
    return { processor, model, RawImage };
  })().catch(error => {
    modelPromise = undefined;
    throw error;
  });
  return modelPromise;
}

async function loadTextModel(localOnly) {
  textModelPromise ??= (async () => {
    const { AutoTokenizer, CLIPTextModelWithProjection, env } = await import('@huggingface/transformers');
    env.cacheDir = path.resolve(process.env.RECOGNITION_MODEL_CACHE_DIR || '.recognition-model-cache');
    const files = { revision, local_files_only: localOnly };
    const tokenizer = await AutoTokenizer.from_pretrained(modelId, files);
    const model = await CLIPTextModelWithProjection.from_pretrained(modelId, {
      ...files, device: 'cpu', dtype: 'q8',
      session_options: { intraOpNumThreads: 2, interOpNumThreads: 1 },
    });
    return { tokenizer, model };
  })().catch(error => {
    textModelPromise = undefined;
    throw error;
  });
  return textModelPromise;
}

export function computeVisualEmbedding(pixels, { localOnly = true } = {}) {
  return enqueueVisual(async () => {
    const { processor, model, RawImage } = await loadVisualModel(localOnly);
    const image = new RawImage(new Uint8ClampedArray(pixels), imageSize, imageSize, 3);
    const inputs = await processor(image);
    let outputs;
    try {
      outputs = await model(inputs);
      const vector = normalizeVector(outputs.image_embeds?.data);
      if (!vector) throw new Error('CLIP returned an invalid image embedding');
      return vector;
    } finally {
      for (const tensor of Object.values(inputs)) tensor?.dispose?.();
      for (const tensor of Object.values(outputs || {})) tensor?.dispose?.();
    }
  });
}

export function computeTextEmbeddings(texts, { localOnly = false } = {}) {
  return enqueueText(async () => {
    const clean = (Array.isArray(texts) ? texts : [texts]).map(t => String(t || '').trim());
    if (!clean.length || clean.some(t => !t)) throw new Error('Text prompt is required');

    const results = new Array(clean.length);
    const missingTexts = [];
    const missingIndexes = [];

    clean.forEach((text, idx) => {
      const hit = textEmbeddingCache.get(text);
      if (hit) results[idx] = hit;
      else {
        missingTexts.push(text);
        missingIndexes.push(idx);
      }
    });

    if (missingTexts.length) {
      const { tokenizer, model } = await loadTextModel(localOnly);
      const inputs = tokenizer(missingTexts, { padding: true, truncation: true });
      let outputs;
      try {
        outputs = await model(inputs);
        const data = outputs.text_embeds?.data;
        if (!data || data.length !== missingTexts.length * VECTOR_SIZE) {
          throw new Error('CLIP returned an invalid text embedding');
        }
        missingTexts.forEach((text, i) => {
          const slice = data.subarray(i * VECTOR_SIZE, (i + 1) * VECTOR_SIZE);
          const vector = normalizeVector(slice);
          if (!vector) throw new Error('CLIP text embedding normalization failed');
          if (textEmbeddingCache.size >= TEXT_CACHE_MAX) {
            const oldestKey = textEmbeddingCache.keys().next().value;
            textEmbeddingCache.delete(oldestKey);
          }
          textEmbeddingCache.set(text, vector);
          results[missingIndexes[i]] = vector;
        });
      } finally {
        for (const tensor of Object.values(inputs)) tensor?.dispose?.();
        for (const tensor of Object.values(outputs || {})) tensor?.dispose?.();
      }
    }

    return results;
  });
}

export async function computeTextEmbedding(text) {
  const [vector] = await computeTextEmbeddings([text]);
  return vector;
}
