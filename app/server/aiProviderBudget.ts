// SERVER ONLY. One admission budget for all paid AI routes in a server instance.
// Reserve immediately before starting a provider request, after awaited catalog reads.
export const AI_PROVIDER_CALLS_PER_UTC_DAY = 100

export type AiProviderBudget = { reserve(): boolean }

export function createAiProviderBudget(configured?: number, clock: () => Date = () => new Date()): AiProviderBudget {
  // Unset means the documented default. Explicit zero disables paid calls;
  // malformed values fail closed, and a large value cannot raise the hard ceiling.
  const limit = configured === undefined ? AI_PROVIDER_CALLS_PER_UTC_DAY
    : Number.isSafeInteger(configured) && configured >= 0 ? Math.min(configured, AI_PROVIDER_CALLS_PER_UTC_DAY) : 0
  let day = '', used = 0
  return {
    reserve() {
      const today = clock().toISOString().slice(0, 10)
      if (today !== day) { day = today; used = 0 }
      if (used >= limit) return false
      used++
      return true
    },
  }
}
