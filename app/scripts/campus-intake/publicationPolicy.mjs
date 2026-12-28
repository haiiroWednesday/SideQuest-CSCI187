// Collection access is not publication permission. Only an explicit, unique
// registry approval may authorize the reviewed-publication operator.
export const PUBLICATION_APPROVAL = 'verified-public-publication-approved'

export function approvedPublicationSource(registry, provider) {
  if (typeof provider !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(provider) ||
      !Array.isArray(registry?.sources)) throw new Error('Unregistered source')
  const matches = registry.sources.filter(entry => entry?.id === provider)
  if (matches.length !== 1) throw new Error('Unregistered or ambiguous source')
  const source = matches[0]
  if (source.access === 'verified-public-review-only') throw new Error('Source is registered for review only')
  if (source.access !== PUBLICATION_APPROVAL) throw new Error('Source is not approved for publication')
  // Live source identities cannot be imported into the stored catalog by this operator.
  if (['scu-livewhale', 'qlusion'].includes(provider)) throw new Error('Source ownership review required before publication')
  if (typeof source.page !== 'string') throw new Error('Invalid registered source page')
  let page
  try { page = new URL(source.page) } catch { throw new Error('Invalid registered source page') }
  if (page.protocol !== 'https:' || page.username || page.password || page.hostname.endsWith('.') ||
      ['events.scu.edu', 'qlusion.com', 'www.qlusion.com'].includes(page.hostname)) {
    throw new Error('Invalid registered source page')
  }
  return { sourceOrigin: page.origin }
}
