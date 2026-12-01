// Which Responses-API endpoint the AI features call, and the fields that depend on the provider (Nov 29).
import { describe, expect, it } from 'vitest'
import { providerFields, responsesUrl } from '../server/aiProvider'

describe('AI provider settings', () => {
  it('defaults to OpenAI with store off and no reasoning', () => {
    expect(responsesUrl({})).toBe('https://api.openai.com/v1/responses')
    expect(providerFields({})).toEqual({ store: false, reasoning: { effort: 'none' } })
  })
  it('uses another provider\'s base URL, trailing slash or not, and only its own effort', () => {
    expect(responsesUrl({ baseUrl: 'https://api.groq.com/openai/v1' })).toBe('https://api.groq.com/openai/v1/responses')
    expect(responsesUrl({ baseUrl: 'https://router.huggingface.co/v1/' })).toBe('https://router.huggingface.co/v1/responses')
    expect(providerFields({ baseUrl: 'https://api.groq.com/openai/v1' })).toEqual({})
    expect(providerFields({ baseUrl: 'https://api.groq.com/openai/v1', reasoningEffort: 'low' })).toEqual({ reasoning: { effort: 'low' } })
  })
  it('refuses anything but a plain https URL, so the key never travels in the clear', () => {
    for (const baseUrl of ['http://api.groq.com/openai/v1', 'not a url', 'https://user:pw@api.groq.com/v1', 'https://api.groq.com/v1?x=1', 'ftp://x.y/v1'])
      expect(responsesUrl({ baseUrl })).toBeNull()
  })
  it('treats a look-alike host as another provider, never as OpenAI', () => {
    expect(providerFields({ baseUrl: 'https://api.openai.com.evil.example/v1' })).toEqual({})
  })
})
