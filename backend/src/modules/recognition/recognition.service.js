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

const MEDIUM_CANDIDATES = [
  { name: 'Oil', prompt: 'an oil painting with rich visible brushstrokes on canvas' },
  { name: 'Acrylic', prompt: 'an acrylic painting with crisp matte modern brushwork' },
  { name: 'Watercolor', prompt: 'a delicate watercolor painting with translucent washes on paper' },
  { name: 'Pastel', prompt: 'a soft pastel or chalk drawing with powdery texture' },
  { name: 'Ink', prompt: 'a traditional ink wash painting or calligraphy artwork on paper' },
  { name: 'Charcoal', prompt: 'a charcoal or graphite sketch drawing' },
  { name: 'Mixed Media', prompt: 'a mixed media collage or experimental textured artwork' },
];

const MOOD_CANDIDATES = [
  { key: 'mysterious', prompt: 'a mysterious nocturnal dark atmospheric painting' },
  { key: 'dramatic', prompt: 'a dramatic intense emotional painting with strong contrast' },
  { key: 'serene', prompt: 'a calm peaceful serene tranquil painting' },
  { key: 'joyful', prompt: 'a warm joyful vibrant sunlit celebratory painting' },
  { key: 'melancholic', prompt: 'a melancholic poetic nostalgic introspective painting' },
  { key: 'energetic', prompt: 'a bold dynamic energetic expressive painting with movement' },
];

function rankSoftmax(imageEmbedding, items, embeddings, scale = 42) {
  if (!items.length || items.length !== embeddings.length) return [];
  const raw = embeddings.map((vec, i) => ({
    item: items[i],
    score: dotProduct(imageEmbedding, vec),
  }));
  const maxLogit = Math.max(...raw.map(r => r.score * scale));
  const exps = raw.map(r => Math.exp(r.score * scale - maxLogit));
  const sumExp = exps.reduce((a, b) => a + b, 0) || 1;
  return raw
    .map((r, i) => ({ ...r, prob: exps[i] / sumExp }))
    .sort((a, b) => b.score - a.score);
}

async function analyzeVisualMetrics(imageBuffer, colors = []) {
  try {
    const img = sharp(imageBuffer);
    const [meta, stats] = await Promise.all([img.metadata(), img.stats()]);
    const w = meta.width || 1;
    const h = meta.height || 1;
    const ratio = w / h;
    const orientation = ratio > 1.14 ? 'landscape' : ratio < 0.88 ? 'portrait' : 'square';
    const aspectRatio = ratio > 1.6 ? '16:9' : ratio > 1.22 ? '4:3' : ratio >= 0.88 ? '1:1' : ratio >= 0.7 ? '3:4' : '9:16';

    const [rChan, gChan, bChan] = stats.channels;
    const r = rChan?.mean ?? 128;
    const g = gChan?.mean ?? 128;
    const b = bChan?.mean ?? 128;
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    const stdLum = 0.299 * (rChan?.stdev ?? 45) + 0.587 * (gChan?.stdev ?? 45) + 0.114 * (bChan?.stdev ?? 45);

    const lighting = luminance < 98 ? 'low_key' : luminance > 172 ? 'high_key' : 'balanced';
    const contrast = stdLum > 60 ? 'high' : stdLum < 38 ? 'soft' : 'moderate';

    // Determine color tone from extracted palette saturation & warmth
    const rgbList = colors.map(rgb).filter(Boolean);
    let avgSat = 0;
    let warmDiff = r - b;
    if (rgbList.length) {
      let satSum = 0;
      let wSum = 0;
      for (const [cr, cg, cb] of rgbList) {
        const mx = Math.max(cr, cg, cb);
        const mn = Math.min(cr, cg, cb);
        satSum += mx === 0 ? 0 : (mx - mn) / mx;
        wSum += cr - cb;
      }
      avgSat = satSum / rgbList.length;
      warmDiff = wSum / rgbList.length;
    }
    const tone = avgSat < 0.16 ? 'monochrome' : warmDiff > 14 ? 'warm' : warmDiff < -12 ? 'cool' : 'neutral';

    return { orientation, aspectRatio, tone, lighting, contrast };
  } catch {
    return null;
  }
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
  const mediumPrompts = MEDIUM_CANDIDATES.map(m => m.prompt);
  const moodPrompts = MOOD_CANDIDATES.map(m => m.prompt);

  const allPrompts = [
    ...stylePrompts,
    ...categoryPrompts,
    ...mediumPrompts,
    ...moodPrompts,
    'an ordinary casual smartphone selfie or street snapshot',
  ];
  if (allPrompts.length <= 1) {
    return { style: null, category: null, medium: null, mood: null, styleBreakdown: [] };
  }

  const allEmbeddings = await embedTexts(allPrompts, { localOnly: true });
  let offset = 0;
  const styleEmbeddings = allEmbeddings.slice(offset, offset + stylePrompts.length);
  offset += stylePrompts.length;
  const categoryEmbeddings = allEmbeddings.slice(offset, offset + categoryPrompts.length);
  offset += categoryPrompts.length;
  const mediumEmbeddings = allEmbeddings.slice(offset, offset + mediumPrompts.length);
  offset += mediumPrompts.length;
  const moodEmbeddings = allEmbeddings.slice(offset, offset + moodPrompts.length);
  const outside = allEmbeddings.at(-1);

  const rankedStyles = rankSoftmax(imageEmbedding, styles, styleEmbeddings, 42);
  const rankedCategories = rankSoftmax(imageEmbedding, categories, categoryEmbeddings, 42);
  const rankedMedia = rankSoftmax(imageEmbedding, MEDIUM_CANDIDATES.map(m => m.name), mediumEmbeddings, 40);
  const rankedMoods = rankSoftmax(imageEmbedding, MOOD_CANDIDATES.map(m => m.key), moodEmbeddings, 40);

  const outsideScore = outside ? dotProduct(imageEmbedding, outside) : 0;
  const isLikelyNonArt = rankedStyles[0] && outsideScore > rankedStyles[0].score + 0.035;

  // Build normalized Top 3 style breakdown summing to 100%
  const top3Raw = rankedStyles.slice(0, 3);
  const top3Sum = top3Raw.reduce((s, x) => s + x.prob, 0) || 1;
  const styleBreakdown = isLikelyNonArt ? [] : top3Raw.map((entry, idx) => ({
    name: entry.item,
    percent: idx === top3Raw.length - 1
      ? Math.max(1, 100 - top3Raw.slice(0, -1).reduce((acc, e) => acc + Math.round((e.prob / top3Sum) * 100), 0))
      : Math.round((entry.prob / top3Sum) * 100),
  }));

  return {
    style: isLikelyNonArt ? null : (rankedStyles[0]?.item ?? null),
    category: isLikelyNonArt ? null : (rankedCategories[0]?.item ?? null),
    medium: isLikelyNonArt ? null : (rankedMedia[0]?.item ?? null),
    mood: rankedMoods[0]?.item ?? null,
    styleBreakdown,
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
  const scoreById = new Map(currentMatches.map(match => [
    match.id,
    Math.round(Math.min(99, Math.max(48, match.score * 100))),
  ]));
  const recommendations = await loadRecommendations(currentMatches.map(match => match.id), userId);
  return recommendations
    .filter(painting => currentImages.get(painting.id) === painting.imageUrl)
    .map(painting => ({ ...painting, matchScore: scoreById.get(painting.id) ?? null }));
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
    medium: isV2 ? (data.medium ?? null) : null,
    mood: isV2 ? (data.mood ?? null) : null,
    styleBreakdown: isV2 && Array.isArray(data.styleBreakdown) ? data.styleBreakdown : [],
    composition: isV2 ? (data.composition ?? null) : null,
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
    const compositionPromise = analyzeVisualMetrics(image, colors);
    let style = null;
    let category = null;
    let medium = null;
    let mood = null;
    let styleBreakdown = [];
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
        medium = clipClass.medium;
        mood = clipClass.mood;
        styleBreakdown = clipClass.styleBreakdown || [];
        if (style || category || medium) analysisStatus = 'category-hint';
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

    let [recommendations, composition] = await Promise.all([visualPromise, compositionPromise]);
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
      style, category, medium, mood, styleBreakdown, composition, confidence: null,
      colors, analysisStatus, recommendationMode, recommendationsAvailable, recommendations,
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
              asset, colors, medium, mood, styleBreakdown, composition,
              analysisStatus, recommendationMode, recommendationsAvailable, classifier: CLASSIFIER_VERSION,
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
