import sharp from 'sharp';
import { db } from '../../config/database.js';
import { ApiError } from '../../utils/ApiError.js';
import { extractDominantColors } from './colorExtractor.js';
import { classifyImage, embedImage, embedTexts } from './inference.js';
import { readRecognitionImage, removeRecognitionImages, storeRecognitionImage } from './recognition.storage.js';
import { loadVisualIndex, rankVisualMatches } from './visualIndex.js';
import { prepareVisualPixels } from './visualModel.js';

const PUBLIC_PAINTINGS = { OR: [{ uploadedById: null }, { featured: true }] };
const INCLUDE_PAINTING = { artist: true, category: true, style: true };
const MAX_PIXELS = 24_000_000;
const CLASSIFIER_VERSION = 'clip-zero-shot-v2';
const LEGACY_VERSIONS = new Set(['category-hint-v1', CLASSIFIER_VERSION]);
const TAXONOMY_TTL_MS = 5 * 60 * 1000;
let taxonomyCache = null;
let taxonomyLoadedAt = 0;

function dotProduct(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function pickBestZeroShot(imageEmbedding, labels, labelEmbeddings, outsideEmbedding) {
  if (!labels.length || labels.length !== labelEmbeddings.length) return null;
  const [best, runnerUp] = labelEmbeddings.map((vector, index) => ({
    name: labels[index],
    score: dotProduct(imageEmbedding, vector),
  })).sort((left, right) => right.score - left.score);
  const outsideScore = outsideEmbedding ? dotProduct(imageEmbedding, outsideEmbedding) : 0;
  const baseline = Math.max(runnerUp?.score ?? 0, outsideScore);
  return best.score >= 0.22 && best.score - baseline >= 0.02 ? best.name : null;
}

async function getTaxonomy() {
  if (taxonomyCache && Date.now() - taxonomyLoadedAt < TAXONOMY_TTL_MS) return taxonomyCache;
  const [styles, categories] = await Promise.all([
    db.style.findMany({ select: { name: true } }),
    db.category.findMany({ select: { name: true } }),
  ]);
  taxonomyCache = {
    styles: [...new Set(styles.map(s => s.name).filter(Boolean))],
    categories: [...new Set(categories.map(c => c.name).filter(Boolean))],
  };
  taxonomyLoadedAt = Date.now();
  return taxonomyCache;
}

async function classifyWithClip(imageEmbedding) {
  const { styles, categories } = await getTaxonomy();
  const stylePrompts = styles.map(name => `a fine art painting in the ${name} style`);
  const categoryPrompts = categories.map(name => `a ${name} painting`);
  const allPrompts = [...stylePrompts, ...categoryPrompts];
  if (!allPrompts.length) return { style: null, category: null, confidence: null };

  const allEmbeddings = await embedTexts([...allPrompts, 'an ordinary photograph or a non-art image'], { localOnly: true });
  const outside = allEmbeddings.at(-1);
  const styleEmbeddings = allEmbeddings.slice(0, stylePrompts.length);
  const categoryEmbeddings = allEmbeddings.slice(stylePrompts.length, -1);

  return {
    style: pickBestZeroShot(imageEmbedding, styles, styleEmbeddings, outside),
    category: pickBestZeroShot(imageEmbedding, categories, categoryEmbeddings, outside),
  };
}

async function prepareImage(buffer) {
  try {
    const image = sharp(buffer, { limitInputPixels: MAX_PIXELS });
    const { format, pages = 1, width, height } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format) || pages !== 1 || !width || !height) {
      throw ApiError.badRequest('Use a still JPEG, PNG or WEBP image');
    }
    return await image.rotate().resize(1280, 1280, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw ApiError.badRequest('Invalid image or image exceeds 24 megapixels');
  }
}

const CATEGORY_HINTS = [
  [/^(?:alp|valley|lakeside|seashore|cliff|volcano)\b/i, 'Landscape'],
  [/^(?:castle|church|palace|monastery)\b/i, 'Architecture'],
  [/^(?:vase|daisy|sunflower|orange|lemon|pineapple|pomegranate)\b/i, 'Still Life'],
];

function categoryHint(predictions) {
  const strongest = predictions[0];
  if (!strongest || strongest.probability < 0.35) return null;
  return CATEGORY_HINTS.find(([label]) => label.test(strongest.className))?.[1] ?? null;
}

function rgb(hex) {
  return /^#[\da-f]{6}$/i.test(hex)
    ? [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16))
    : null;
}

function paletteSimilarity(reference, candidate) {
  if (!reference.length || !Array.isArray(candidate)) return 0;
  const palette = candidate.map(rgb).filter(Boolean);
  if (!palette.length) return 0;
  return reference.reduce((sum, color) => sum + Math.max(0, ...palette.map(other => {
    const distance = Math.hypot(...color.map((channel, index) => channel - other[index]));
    return 1 - distance / 180;
  })), 0) / reference.length;
}

async function recommend(colors, category, userId) {
  if (!colors.length && !category) return [];
  const reference = colors.map(rgb).filter(Boolean);
  const matches = category ? { category: { name: category } } : null;
  const [paletteCandidates, categoryCandidates] = await Promise.all([
    reference.length ? db.painting.findMany({
      where: { AND: [PUBLIC_PAINTINGS, { dominantColors: { not: null } }] },
      orderBy: { id: 'desc' },
      take: 300,
      select: { id: true, categoryId: true, dominantColors: true },
    }) : [],
    matches ? db.painting.findMany({
      where: { AND: [PUBLIC_PAINTINGS, matches] },
      orderBy: { id: 'desc' },
      take: 50,
      select: { id: true, categoryId: true, dominantColors: true },
    }) : [],
  ]);
  const categoryIds = new Set(categoryCandidates.map(item => item.categoryId));
  const candidates = new Map([...paletteCandidates, ...categoryCandidates].map(item => [item.id, item]));
  const ids = [...candidates.values()].map(item => ({
    id: item.id,
    score: paletteSimilarity(reference, item.dominantColors) + (categoryIds.has(item.categoryId) ? 0.45 : 0),
  })).filter(item => item.score >= 0.28)
    .sort((left, right) => right.score - left.score || right.id - left.id)
    .slice(0, 6).map(item => item.id);
  return loadRecommendations(ids, userId);
}

async function recommendByEmbedding(imageEmbedding, userId) {
  if (!imageEmbedding) return [];
  const index = await loadVisualIndex();
  if (!index.length) return [];
  const matches = rankVisualMatches(imageEmbedding, index);
  if (!matches.length) return [];
  const available = await db.painting.findMany({
    where: { AND: [PUBLIC_PAINTINGS, { id: { in: matches.map(match => match.id) } }] },
    select: { id: true, imageUrl: true },
  });
  const currentImages = new Map(available.map(item => [item.id, item.imageUrl]));
  const currentMatches = matches.filter(match => currentImages.get(match.id) === match.imageUrl).slice(0, 6);
  const recommendations = await loadRecommendations(currentMatches.map(match => match.id), userId);
  return recommendations.filter(painting => currentImages.get(painting.id) === painting.imageUrl);
}

async function loadRecommendations(ids, userId) {
  if (!ids.length) return [];
  const paintings = await db.painting.findMany({
    where: { AND: [{ id: { in: ids } }, PUBLIC_PAINTINGS] },
    include: INCLUDE_PAINTING,
  });
  const favorites = userId && paintings.length ? await db.favorite.findMany({
    where: { userId, paintingId: { in: paintings.map(painting => painting.id) } },
    select: { paintingId: true },
  }) : [];
  const favoriteIds = new Set(favorites.map(item => item.paintingId));
  const byId = new Map(paintings.map(item => [item.id, { ...item, isFavorited: favoriteIds.has(item.id) }]));
  return ids.map(id => byId.get(id)).filter(Boolean);
}

function metadata(item) {
  const value = item.dominantColors;
  return Array.isArray(value) ? { colors: value } : value || {};
}

function normalizeHistory(item) {
  const data = metadata(item);
  const isRecognized = LEGACY_VERSIONS.has(data.classifier);
  const isV2 = data.classifier === CLASSIFIER_VERSION;
  return {
    id: item.id,
    hasImage: Boolean(data.asset || item.imageUrl),
    style: isV2 ? item.detectedStyle : null,
    category: isRecognized ? item.detectedCategory : null,
    confidence: isV2 ? item.confidence : null,
    colors: Array.isArray(data.colors) ? data.colors.filter(color => typeof color === 'string' && rgb(color)) : [],
    analysisStatus: isRecognized ? data.analysisStatus : 'legacy',
    recommendationMode: data.recommendationMode === 'visual' ? 'visual' : 'palette',
    recommendationsAvailable: data.recommendationsAvailable !== false,
    createdAt: item.createdAt,
  };
}

async function ownedResult(userId, id) {
  const item = await db.uploadedImage.findFirst({ where: { id, userId } });
  if (!item) throw ApiError.notFound('Recognition result not found');
  return item;
}

export const recognitionService = {
  async analyze(buffer, userId) {
    const image = await prepareImage(buffer);
    const colors = await extractDominantColors(image);
    let style = null;
    let category = null;
    let analysisStatus = 'palette-only';
    const pixels = colors.length ? new Uint8Array(await prepareVisualPixels(image)) : null;

    let imageEmbedding = null;
    if (pixels) {
      try {
        imageEmbedding = await embedImage(pixels);
      } catch (error) {
        console.warn('CLIP image embedding unavailable:', error.message);
      }
    }

    const visualPromise = recommendByEmbedding(imageEmbedding, userId).catch(error => {
      console.warn('Visual artwork matching unavailable:', error.message);
      return [];
    });

    if (imageEmbedding) {
      try {
        const clipClass = await classifyWithClip(imageEmbedding);
        style = clipClass.style;
        category = clipClass.category;
        if (style || category) analysisStatus = 'category-hint';
      } catch (error) {
        console.warn('CLIP zero-shot classification unavailable:', error.message);
      }
    }

    if (!imageEmbedding && pixels) {
      try {
        category = categoryHint(await classifyImage(pixels));
        if (category) analysisStatus = 'category-hint';
      } catch (error) {
        if (!imageEmbedding) analysisStatus = 'model-unavailable';
        console.warn('Fallback MobileNet classifier unavailable:', error.message);
      }
    }

    let recommendations = await visualPromise;
    const recommendationMode = recommendations.length ? 'visual' : 'palette';
    if (recommendationMode === 'visual' && analysisStatus === 'palette-only') analysisStatus = 'visual-matching';
    let recommendationsAvailable = true;
    if (!recommendations.length) {
      try {
        recommendations = await recommend(colors, category, userId);
      } catch (error) {
        recommendationsAvailable = false;
        console.warn('Recognition recommendations unavailable:', error.message);
      }
    }

    const result = {
      style, category, confidence: null, colors, analysisStatus, recommendationMode, recommendationsAvailable, recommendations,
      id: null, hasImage: false, createdAt: new Date(),
    };

    if (userId) {
      const asset = await storeRecognitionImage(image);
      let history;
      try {
        history = await db.$transaction(tx => tx.uploadedImage.create({
          data: {
            userId,
            imageUrl: '',
            detectedStyle: style,
            detectedCategory: category,
            confidence: null,
            dominantColors: {
              asset, colors, analysisStatus, recommendationMode, recommendationsAvailable, classifier: CLASSIFIER_VERSION,
              recommendationIds: recommendations.map(item => item.id),
            },
          },
        }));
      } catch (error) {
        await removeRecognitionImages({ dominantColors: { asset } }).catch(cleanup => {
          console.error('Could not clean up recognition upload:', cleanup.message);
        });
        throw error;
      }
      Object.assign(result, { id: history.id, hasImage: true, createdAt: history.createdAt });
    }

    void db.analytics.create({ data: { metric: 'recognition' } })
      .catch(error => console.warn('Recognition analytics unavailable:', error.message));
    return result;
  },

  async history(userId) {
    const items = await db.uploadedImage.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return items.map(normalizeHistory);
  },

  async getHistoryItem(userId, id) {
    const item = await ownedResult(userId, id);
    const record = normalizeHistory(item);
    let recommendations = [];
    try {
      const ids = metadata(item).recommendationIds;
      recommendations = record.analysisStatus === 'legacy'
        ? await recommend(record.colors, null, userId)
        : await loadRecommendations(Array.isArray(ids) ? ids : [], userId);
    } catch (error) {
      record.recommendationsAvailable = false;
      console.warn('Recognition history recommendations unavailable:', error.message);
    }
    return { ...record, recommendations };
  },

  async getHistoryImage(userId, id) {
    return readRecognitionImage(await ownedResult(userId, id));
  },

  async deleteHistoryItem(userId, id) {
    const item = await ownedResult(userId, id);
    await removeRecognitionImages(item);
    await db.uploadedImage.deleteMany({ where: { id, userId } });
    return { deleted: true };
  },
};
