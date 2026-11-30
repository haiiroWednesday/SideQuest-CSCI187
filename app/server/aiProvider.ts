// SERVER-ONLY: which Responses-API provider the AI features call, and the request fields that depend on it.
// OpenAI is the default. Any provider that speaks OpenAI's Responses API can stand in by setting
// SIDEQUEST_AI_BASE_URL (for example Groq's free tier at https://api.groq.com/openai/v1), with its own key in
// SIDEQUEST_AI_API_KEY. Only https is accepted, so the key never travels in the clear (Nov 29).
export const OPENAI_BASE_URL = 'https://api.openai.com/v1'

export type AiProviderSettings = { baseUrl?: string; reasoningEffort?: string }

/** The provider's Responses endpoint, or null when the base URL is not a plain https origin and path. */
export function responsesUrl(settings: AiProviderSettings): string | null {
  const raw = (settings.baseUrl ?? '').trim() || OPENAI_BASE_URL
  let url: URL
  try { url = new URL(raw) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}/responses`
}

/** Fields that differ by provider: OpenAI takes store:false and effort "none"; others get the effort they are set to. */
export function providerFields(settings: AiProviderSettings): Record<string, unknown> {
  const openai = responsesUrl(settings)?.startsWith(`${OPENAI_BASE_URL}/`) ?? false
  const effort = settings.reasoningEffort?.trim() || (openai ? 'none' : undefined)
  return { ...(openai ? { store: false } : {}), ...(effort ? { reasoning: { effort } } : {}) }
}
