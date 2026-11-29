// One process-local budget across all paid AI routes. Reserve synchronously at
// the provider boundary, after any catalog await. Failed attempts count too.
export const MAX_AI_PROVIDER_CALLS_PER_DAY = 100
export type AiProviderBudget = { reserve(now: Date): boolean }

export function createAiProviderBudget(configured?: number): AiProviderBudget {
  const limit = typeof configured === 'number' && Number.isSafeInteger(configured) && configured >= 0
    ? Math.min(configured, MAX_AI_PROVIDER_CALLS_PER_DAY) : MAX_AI_PROVIDER_CALLS_PER_DAY
  const dayFormat = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' })
  let day = '', used = 0
  return {
    reserve(now) {
      const key = dayFormat.format(now)
      if (day !== key) { day = key; used = 0 }
      if (used >= limit) return false
      used++
      return true
    },
  }
}
