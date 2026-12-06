import type { Tier } from '@hive/shared'

/**
 * FreeLLMAPI (github.com/tashfeenahmed/freellmapi) is a router the user runs on their own PC. It pools free tiers from
 * many providers behind one OpenAI-compatible address and one "unified" key, and fails over when one is rate-limited.
 * Hive talks to it like any OpenAI-compatible provider; this file holds what is special about it.
 */
export const FREELLMAPI_ADDRESSES = ['http://localhost:3001/v1', 'http://127.0.0.1:31415/v1']

/** The router's own picks, switched on when it is connected. "auto:smart" for planning, "auto:fast" for small jobs. */
export const FREELLMAPI_DEFAULT_MODELS = ['auto:smart', 'auto', 'auto:fast']

export const FREELLMAPI_HOME = 'https://github.com/tashfeenahmed/freellmapi#quick-start'

/** Any answer from /models means the router is up; 401 just means no key was sent yet. */
export function isFreeLlmApiAnswer(status: number | null): boolean {
  return status !== null && (status < 300 || status === 401 || status === 403)
}

/**
 * A routed request can land on any free model, from small and fast to fairly capable, so Hive plans for the weaker end:
 * never top tier, and a context window most free models have.
 */
export function freeLlmApiModel(model: string): { label: string; tier: Tier; codingScore: number; contextTokens: number } {
  const routed: Record<string, { word: string; tier: Tier; codingScore: number }> = {
    'auto:smart': { word: 'smart', tier: 'lead', codingScore: 70 },
    auto: { word: 'auto', tier: 'lead', codingScore: 62 },
    'auto:fast': { word: 'fast', tier: 'worker', codingScore: 50 }
  }
  const r = routed[model]
  if (r) return { label: `FreeLLMAPI ${r.word} (routed, free)`, tier: r.tier, codingScore: r.codingScore, contextTokens: 32768 }
  return { label: `${model} (FreeLLMAPI, free)`, tier: 'worker', codingScore: 55, contextTokens: 32768 }
}
