import { createHash } from 'node:crypto';
import { chatbotService } from '../chatbot/chatbot.service.js';
import { localizePainting } from '../../utils/i18n.js';
import { paintingService } from './painting.service.js';

const pendingSummaries = new Map();

export async function getPaintingSummary(painting, lang) {
  const localized = localizePainting(painting, lang);
  const facts = {
    title: localized.title,
    artist: localized.artist?.name ?? null,
    style: localized.style?.name ?? null,
    medium: localized.medium ?? null,
    surface: localized.surface ?? null,
    year: localized.year ?? null,
    description: localized.description?.slice(0, 6000) ?? null,
  };
  const fingerprint = createHash('sha256').update(JSON.stringify(facts)).digest('hex');
  const cached = painting.translations?.aiSummaries?.[lang];
  if (cached?.fingerprint === fingerprint && typeof cached.text === 'string' && cached.text.trim()) {
    return { summary: cached.text, cached: true, language: lang };
  }
  // The old generator always used an English system prompt.
  const legacy = lang === 'en' && !cached ? painting.aiSummary?.trim() : '';
  if (legacy && /[.!?][”"')\]]*$/.test(legacy)) {
    return { summary: legacy, cached: true, language: lang };
  }

  const key = `${painting.id}:${lang}:${fingerprint}`;
  let pending = pendingSummaries.get(key);
  if (!pending) {
    pending = (async () => {
      const summary = await chatbotService.summarisePainting(facts, lang);
      try {
        await paintingService.saveAiSummary(painting.id, lang, { fingerprint, text: summary });
      } catch {
        console.warn('Could not persist a generated artwork summary');
      }
      return { summary, cached: false, language: lang };
    })().finally(() => pendingSummaries.delete(key));
    pendingSummaries.set(key, pending);
  }
  return pending;
}
