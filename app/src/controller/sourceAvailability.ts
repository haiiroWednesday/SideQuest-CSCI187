// Controller: fetch public source availability separately from the event array.
export async function readUnavailableSources(fetcher: typeof fetch = fetch): Promise<string[] | null> {
  try {
    const response = await fetcher('/api/catalog/availability', { credentials: 'same-origin', signal: AbortSignal.timeout(5000) })
    if (!response.ok) return null
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || !('unavailable' in data) || !Array.isArray(data.unavailable)) return null
    if (data.unavailable.length > 100 || !data.unavailable.every((name: unknown) => typeof name === 'string' && name.length > 0 && name.length <= 200)) return null
    return [...new Set<string>(data.unavailable)].sort()
  } catch { return null }
}
