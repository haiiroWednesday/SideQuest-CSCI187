// MODEL: a Bronco game's title as students say it. Both feeds that list games (the athletics schedule and SCU's
// calendar) start every title with "Santa Clara University", and the athletics feed adds a result ("[W] ").
/** "[W] Santa Clara University Men's Basketball vs Towson" → "Men's Basketball vs Towson". A promotion after
 *  " - " is dropped only when the whole title would not fit the catalog's 120 characters. */
export function gameTitle(summary: string): string {
  const title = summary.replace(/^\s*\[[A-Z]\]\s*/, '').replace(/^santa clara university\s+/i, '')
  return title.length <= 120 ? title : title.split(' - ')[0]!
}
