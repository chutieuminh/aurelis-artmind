import { Router } from 'express';
import { recommendationService } from './recommendation.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth, requireUser, optionalAuth } from '../../middleware/auth.js';
import { getRequestLang, localizePainting } from '../../utils/i18n.js';

const router = Router();

router.get('/preview', optionalAuth, asyncHandler(async (req, res) => {
  const lang = getRequestLang(req);
  const items = await recommendationService.getTrendingPreview();
  res.json({ success: true, data: items.map((p) => localizePainting(p, lang)) });
}));

router.get('/', requireAuth, requireUser, asyncHandler(async (req, res) => {
  const lang = getRequestLang(req);
  const items = await recommendationService.getForUser(req.user.id);
  res.json({
    success: true,
    data: items.map((item) => (item?.painting ? { ...item, painting: localizePainting(item.painting, lang) } : localizePainting(item, lang))),
  });
}));

router.post('/rebuild', requireAuth, requireUser, asyncHandler(async (req, res) => {
  const count = await recommendationService.rebuildForUser(req.user.id);
  res.json({ success: true, data: { generated: count } });
}));

export default router;
