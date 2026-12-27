import { Router } from 'express';
import { z } from 'zod';
import { searchService } from './search.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { getPagination, buildMeta } from '../../utils/pagination.js';
import { aiLimiter } from '../../middleware/rateLimit.js';
import { getRequestLang, localizePainting } from '../../utils/i18n.js';

const router = Router();

const schema = z.object({
  body: z.object({ query: z.string().min(2).max(200) }),
});

router.post('/', aiLimiter, validate(schema), asyncHandler(async (req, res) => {
  const lang = getRequestLang(req);
  const { page, limit, skip, take } = getPagination(req.query);
  const { filters, items, total, parser } = await searchService.search(req.body.query, { skip, take });
  res.json({
    success: true,
    data: items.map((p) => localizePainting(p, lang)),
    meta: { ...buildMeta(page, limit, total), parsedFilters: filters, parser },
  });
}));

export default router;
