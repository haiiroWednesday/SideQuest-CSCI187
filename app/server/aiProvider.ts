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

/** One server log line when the provider refuses or stops early: status and the provider's error code only,
 *  never the key, the student's words or the catalog. Without it a failed call is invisible on the host. */
export async function noteProviderProblem(where: string, response: Response | null, data?: unknown): Promise<void> {
  try {
    if (response && !response.ok) {
      const body = await response.clone().json().catch(() => null) as { error?: { code?: unknown; type?: unknown; message?: unknown } | string } | null
      const err = body && typeof body.error === 'object' ? body.error : null
      const code = err ? String(err.code ?? err.type ?? '').slice(0, 60) : typeof body?.error === 'string' ? body.error.slice(0, 80) : ''
      const message = err && typeof err.message === 'string' ? err.message.replace(/sk-[\w-]+|hf_\w+|gsk_\w+/g, '[key]').slice(0, 160) : ''
      console.warn(`AI provider (${where}): HTTP ${response.status} ${code} ${message}`.trim())
    } else if (data && typeof data === 'object') {
      const d = data as { status?: unknown; incomplete_details?: { reason?: unknown }; error?: { code?: unknown; message?: unknown } | null }
      const err = d.error && typeof d.error === 'object' ? `${String(d.error.code ?? '')} ${typeof d.error.message === 'string' ? d.error.message.replace(/sk-[\w-]+|hf_\w+|gsk_\w+/g, '[key]').slice(0, 200) : ''}` : ''
      console.warn(`AI provider (${where}): response status ${String(d.status)} ${String(d.incomplete_details?.reason ?? '')} ${err}`.trim())
    }
  } catch { /* logging never breaks the request */ }
}
