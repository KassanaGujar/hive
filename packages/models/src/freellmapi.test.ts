import { describe, expect, it } from 'vitest'
import { FREELLMAPI_ADDRESSES, freeLlmApiModel, isFreeLlmApiAnswer } from './freellmapi'

describe('FreeLLMAPI', () => {
  it('looks on the Docker port and the desktop app port, on this PC only', () => {
    expect(FREELLMAPI_ADDRESSES).toEqual(['http://localhost:3001/v1', 'http://127.0.0.1:31415/v1'])
  })

  it('counts any HTTP answer from /models as running, even 401 before a key is pasted', () => {
    expect(isFreeLlmApiAnswer(200)).toBe(true)
    expect(isFreeLlmApiAnswer(401)).toBe(true)
    expect(isFreeLlmApiAnswer(null)).toBe(false)
    expect(isFreeLlmApiAnswer(404)).toBe(false)
  })

  it('treats routed free models as mid-strength, never top tier', () => {
    expect(freeLlmApiModel('auto:smart')).toMatchObject({ tier: 'lead', label: 'FreeLLMAPI smart (routed, free)' })
    expect(freeLlmApiModel('auto')).toMatchObject({ tier: 'lead', label: 'FreeLLMAPI auto (routed, free)' })
    expect(freeLlmApiModel('auto:fast')).toMatchObject({ tier: 'worker', label: 'FreeLLMAPI fast (routed, free)' })
    expect(freeLlmApiModel('llama-3.3-70b')).toMatchObject({ tier: 'worker', label: 'llama-3.3-70b (FreeLLMAPI, free)' })
    for (const m of ['auto', 'auto:smart', 'auto:fast', 'x']) {
      expect(freeLlmApiModel(m).tier).not.toBe('top')
      // the router can land on a small-context model, so plan for one
      expect(freeLlmApiModel(m).contextTokens).toBeLessThanOrEqual(32768)
    }
  })
})
