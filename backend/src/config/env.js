import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const required = ['DATABASE_URL', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  // Fail fast on boot rather than crashing mid-request later.
  throw new Error(`Missing required env vars: ${missing.join(', ')}`);
}

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/openai/';
const GEMINI_DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export function resolveAiConfig(source) {
  const geminiKey = source.GEMINI_API_KEY?.trim() || source.GOOGLE_API_KEY?.trim();
  const legacyKey = source.OPENAI_API_KEY?.trim();
  const base = source.OPENAI_BASE_URL?.trim();
  const legacyModel = source.OPENAI_MODEL?.trim();
  const geminiModel = source.GEMINI_MODEL?.trim();
  let url;
  try {
    if (base) url = new URL(base);
  } catch { /* Invalid provider URL is reported through the AI service. */ }
  const googleHost = url?.hostname === 'generativelanguage.googleapis.com';
  const useGemini = Boolean(geminiKey || geminiModel || googleHost || /^(?:models\/)?gemini-/i.test(legacyModel || ''));
  if (useGemini) {
    const compatibleModel = /^(?:models\/)?gemini-/i.test(legacyModel || '') ? legacyModel : '';
    const selected = (geminiModel || compatibleModel).replace(/^models\//, '');
    const model = selected === 'gemini-2.5-flash' || !selected ? GEMINI_DEFAULT_MODEL : selected;
    return {
      provider: 'gemini',
      apiKey: geminiKey || (googleHost || !base ? legacyKey : '') || '',
      baseURL: GEMINI_URL,
      model,
      invalid: !/^gemini-[a-z0-9._-]+$/i.test(model) || Boolean(!geminiKey && base && !googleHost),
    };
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url?.hostname);
  return {
    provider: base ? 'compatible' : 'openai',
    apiKey: legacyKey || '',
    model: legacyModel || 'gpt-4o-mini',
    baseURL: base || 'https://api.openai.com/v1',
    invalid: Boolean(base && (!url || url.username || url.password || url.search || url.hash
      || (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)))),
  };
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL,
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    accessTtl: process.env.JWT_ACCESS_TTL || '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL || '7d',
  },
  ai: resolveAiConfig(process.env),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
};
