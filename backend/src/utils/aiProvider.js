import OpenAI from 'openai';
import { db } from '../config/database.js';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

const errors = {
  not_configured: [503, 'AI service is not configured'],
  invalid_config: [503, 'AI service configuration is invalid'],
  credentials_rejected: [503, 'AI provider denied access'],
  model_unavailable: [503, 'AI model is unavailable'],
  quota_exceeded: [503, 'AI provider is temporarily rate limited'],
  timeout: [504, 'AI provider timed out'],
  invalid_response: [502, 'AI provider returned an incomplete response'],
  provider_unavailable: [503, 'AI provider is temporarily unavailable'],
};

class AiProviderError extends ApiError {
  constructor(reason, upstreamStatus) {
    super(...errors[reason], { reason });
    this.upstreamStatus = upstreamStatus;
  }
}

function classifyError(error) {
  if (error instanceof AiProviderError) return error;
  const status = Number.isInteger(error?.status) ? error.status : undefined;
  const details = error?.error?.details;
  const upstreamReason = Array.isArray(details) ? details.find(entry => entry?.reason)?.reason : undefined;
  const invalidKey = error?.code === 'invalid_api_key' || /^(API_KEY_INVALID|API_KEY_EXPIRED|API_KEY_SERVICE_BLOCKED)$/.test(upstreamReason || '');
  const reason = error instanceof OpenAI.APIConnectionTimeoutError ? 'timeout'
    : status === 401 || status === 403 || invalidKey ? 'credentials_rejected'
    : status === 404 ? 'model_unavailable'
    : status === 429 ? 'quota_exceeded'
    : status === 400 ? 'invalid_config'
    : 'provider_unavailable';
  return new AiProviderError(reason, status);
}

let client;
let cooldown;

function getClient() {
  if (env.ai.invalid) throw new AiProviderError('invalid_config');
  if (!env.ai.apiKey) throw new AiProviderError('not_configured');
  client ??= new OpenAI({
    apiKey: env.ai.apiKey,
    baseURL: env.ai.baseURL,
    organization: null,
    project: null,
    maxRetries: 0,
    fetch: (input, options) => globalThis.fetch(input, { ...options, redirect: 'error' }),
  });
  return client;
}

function recordCall(feature, started, { error, tokensUsed } = {}) {
  const metadata = {
    feature,
    provider: env.ai.provider,
    model: env.ai.model,
    outcome: error ? 'failed' : 'ok',
    reason: error?.details.reason,
    upstreamStatus: error?.upstreamStatus,
    durationMs: Math.round(performance.now() - started),
    tokensUsed: tokensUsed ?? null,
  };
  void db.analytics.create({ data: { metric: 'ai_provider', metadata } }).catch(() => {
    console.warn('Could not save AI provider diagnostics');
  });
}

export const invalidAiResponse = () => new AiProviderError('invalid_response');

export async function requestAi(feature, params, { timeout = 8_000, parse = text => text } = {}) {
  const started = performance.now();
  try {
    const provider = getClient();
    if (cooldown?.until > Date.now()) throw cooldown.error;
    const completion = await provider.chat.completions.create({ ...params, model: env.ai.model }, { timeout });
    const choice = completion?.choices?.[0];
    const text = typeof choice?.message?.content === 'string' ? choice.message.content.trim() : '';
    if (!text || (choice.finish_reason && choice.finish_reason !== 'stop')) throw invalidAiResponse();
    const value = parse(text);
    const usage = completion.usage?.total_tokens;
    const tokensUsed = Number.isSafeInteger(usage) && usage >= 0 ? usage : null;
    recordCall(feature, started, { tokensUsed });
    return { value, tokensUsed };
  } catch (cause) {
    const error = classifyError(cause);
    const reason = error.details.reason;
    if (cooldown?.error !== error && ['credentials_rejected', 'model_unavailable', 'quota_exceeded'].includes(reason)) {
      cooldown = { error, until: Date.now() + (reason === 'quota_exceeded' ? 15_000 : 60_000) };
    }
    recordCall(feature, started, { error });
    throw error;
  }
}
