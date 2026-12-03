// CONTROLLER: who may report a post, and sending the report. The database weighs reports and hides a post on
// its own (model/postTrust.ts); nothing here counts them.
import { EventCatalogError, type EventCatalogPort } from '../model/eventCatalog'
import { isOfficialListing, type ReportReason } from '../model/postTrust'
export type { ReportReason }

/** The two reasons, as the buttons say them. */
export const REPORT_CHOICES: { reason: ReportReason; label: string }[] = [
  { reason: 'not_real', label: 'Not a real event' },
  { reason: 'wrong_details', label: 'Wrong time or place' },
]

/** A signed-in student may report someone else's post, when the server takes reports. */
export function canReport(options: { reporting: boolean; signedIn: boolean; owns: boolean; catalog: EventCatalogPort },
  event: { id: string; source?: string }): boolean {
  return options.reporting && options.signedIn && !options.owns && Boolean(options.catalog.reportPost) && !isOfficialListing(event)
}

// Posts reported from this tab, so a redrawn ticket still says thank you instead of offering Report again.
const sent = new Set<string>()
export const reportedHere = (id: string): boolean => sent.has(id)

/** Sends one report. Returns null when it went through, or what to say when it did not. */
export async function sendReport(catalog: EventCatalogPort, id: string, reason: ReportReason): Promise<string | null> {
  if (!catalog.reportPost) return 'Reporting isn’t available right now.'
  try { await catalog.reportPost(id, reason); sent.add(id); return null }
  catch (error) { return error instanceof EventCatalogError ? error.message : 'Could not send your report. Try again.' }
}
