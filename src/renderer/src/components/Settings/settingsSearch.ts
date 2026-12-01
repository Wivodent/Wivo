/** Settings' front page, the parts with no screen (the board SettingsHome, 2026-12-01). */
export const SECTIONS = ['clinic', 'jobs', 'money', 'clients', 'app'] as const
export type SectionKey = (typeof SECTIONS)[number]

/** Does a tile match the search? Every word must be in its title, description or keywords. */
export function tileMatches(tile: { title: string; desc: string; keywords: string }, query: string): boolean {
  const hay = `${tile.title} ${tile.desc} ${tile.keywords}`.toLowerCase()
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w))
}
