import { Router } from 'express';
import { recognitionService } from './recognition.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { requireAuth, requireUser } from '../../middleware/auth.js';
import { upload } from '../../middleware/upload.js';
import { aiLimiter } from '../../middleware/rateLimit.js';
import { getRequestLang, localizePainting, translateCategoryName, translateMedium, translateStyleName } from '../../utils/i18n.js';

function localizeRecognition(result, lang) {
  if (!result) return result;
  return {
    ...result,
    style: result.style ? translateStyleName(result.style, result.style, lang) : result.style,
    category: result.category ? translateCategoryName(result.category, result.category, lang) : result.category,
    medium: result.medium ? translateMedium(result.medium, lang) : result.medium,
    styleBreakdown: Array.isArray(result.styleBreakdown)
      ? result.styleBreakdown.map((item) => ({
        ...item,
        name: translateStyleName(item.name, item.name, lang),
      }))
      : [],
    recommendations: Array.isArray(result.recommendations)
      ? result.recommendations.map((p) => localizePainting(p, lang))
      : result.recommendations,
  };
}

const router = Router();

function requireSessionIfRequested(req, res, next) {
  if (req.get('authorization') || req.get('x-recognition-session') === 'required') {
    return requireAuth(req, res, next);
  }
  return next();
}

function parseId(req, _res, next, value) {
  const id = /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(id) || id <= 0) return next(ApiError.badRequest('Invalid recognition id'));
  req.recognitionId = id;
  return next();
}

router.param('id', parseId);

router.post('/', requireSessionIfRequested, aiLimiter, upload.single('image'), asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No image uploaded (field name: "image")');
  const lang = getRequestLang(req);
  const userId = req.user?.role === 'ADMIN' ? undefined : req.user?.id;
  const result = await recognitionService.analyze(req.file.buffer, userId);
  res.json({ success: true, data: localizeRecognition(result, lang) });
}));

router.use('/history', requireAuth, requireUser, (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/history', asyncHandler(async (req, res) => {
  const lang = getRequestLang(req);
  const items = await recognitionService.history(req.user.id);
  res.json({ success: true, data: items.map((item) => localizeRecognition(item, lang)) });
}));

router.get('/history/:id', asyncHandler(async (req, res) => {
  const lang = getRequestLang(req);
  const item = await recognitionService.getHistoryItem(req.user.id, req.recognitionId);
  res.json({
    success: true,
    data: localizeRecognition(item, lang),
  });
}));

router.get('/history/:id/image', asyncHandler(async (req, res) => {
  const { buffer, format } = await recognitionService.getHistoryImage(req.user.id, req.recognitionId);
  res.type(format).send(buffer);
}));

router.delete('/history/:id', asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: await recognitionService.deleteHistoryItem(req.user.id, req.recognitionId),
  });
}));

export default router;
