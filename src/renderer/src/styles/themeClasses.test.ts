/**
 * Every colour class made from a theme token names a colour that exists
 * (tailwind.config.js). Tailwind drops a class it does not know without a
 * word: `text-late-ink` (the token is `late`) left Overview's late times and
 * Invoices' late due dates in plain ink (found 2026-12-14).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
// @ts-expect-error tailwind.config.js is plain JavaScript, without types
import config from '../../../../tailwind.config.js'

type Colours = Record<string, string | Record<string, string>>
const colours = (config as { theme: { extend: { colors: Colours } } }).theme.extend.colors

/** The theme's colour names: `late`, `ink`, `ink-soft`, `seg-ink` … (DEFAULT is the bare name). */
const names = new Set<string>()
for (const [k, v] of Object.entries(colours)) {
  if (typeof v === 'string') { names.add(k); continue }
  for (const sub of Object.keys(v)) names.add(sub === 'DEFAULT' ? k : `${k}-${sub}`)
}
// Classes written by hand in styles/index.css (.border-page-rule …) exist too.
for (const m of readFileSync(join(__dirname, 'index.css'), 'utf8').matchAll(/\.((?:text|bg|border|ring|outline|fill|stroke|divide)-[a-z-]+)\b/g)) {
  names.add(m[1].replace(/^(?:text|bg|border|ring|outline|fill|stroke|divide)-/, ''))
}
/** The roots worth checking: a class on one of these is a theme token, never a Tailwind colour. */
const roots = [...new Set([...names].map(n => n.split('-')[0]))].filter(r => !['stage'].includes(r))

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) return files(p)
    return /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) ? [p] : []
  })
}

describe('theme colour classes', () => {
  it('name colours the theme has', () => {
    const re = new RegExp(`(?<![\\w-])(?:[a-z-]+:)*(?:text|bg|border|ring|outline|fill|stroke|divide|from|to|via|accent|decoration|placeholder)-((?:${roots.join('|')})(?:-[a-z]+)*)(?:\\/\\[?[\\d.]+\\]?)?(?![\\w-])`, 'g')
    const bad: string[] = []
    for (const f of files(join(__dirname, '..'))) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(re)) {
        const name = m[1]
        // `border-line` and the like are names; Tailwind's own sizes on a root are not colours (border-2 never matches a root).
        if (!names.has(name)) bad.push(`${f.split(/[\\/]src[\\/]/).pop()}: ${m[0]}`)
      }
    }
    expect(bad).toEqual([])
  })
})
