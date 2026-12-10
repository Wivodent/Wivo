#!/usr/bin/env node
/**
 * Dentiks: step pay cutover. Puts the mapping and the engine in front of each
 * part, so each is ONE paste into the SQL Editor (README.md):
 *
 *   node sql/maintenance/dentiks-step-pay-cutover/build.mjs [mapping file]
 *
 * writes out/1-preview.sql, out/2-cutover.sql and out/3-check.sql next to
 * this file (out/ is not committed: it holds the mapping). The mapping is
 * mapping.sql unless another file is named. Refuses a mapping that is not
 * ASCII: a pasted non-ASCII character is how the SQL Editor garbled sql/155.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const PARTS = { '1-preview.sql': 'preview.sql', '2-cutover.sql': 'cutover.sql', '3-check.sql': 'check.sql' }

/** The first non-ASCII character of a text, with its line, or null. */
export function nonAscii(text) {
  const i = [...text].findIndex(ch => ch.charCodeAt(0) > 127)
  if (i < 0) return null
  const before = [...text].slice(0, i).join('')
  return { line: before.split('\n').length, char: [...text][i] }
}

/** One part as pasted: the mapping, the engine, the part. */
export function buildPart(mapping, part) {
  const read = f => readFileSync(join(HERE, f), 'utf8')
  return [mapping.trimEnd(), '', read('engine.sql').trimEnd(), '', read(part).trimEnd(), ''].join('\n')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mappingFile = resolve(process.argv[2] ?? join(HERE, 'mapping.sql'))
  const mapping = readFileSync(mappingFile, 'utf8')
  const bad = nonAscii(mapping)
  if (bad) {
    console.error(`${mappingFile}: line ${bad.line} has "${bad.char}", which is not ASCII. Write it with plain letters.`)
    process.exit(1)
  }
  const out = join(HERE, 'out')
  mkdirSync(out, { recursive: true })
  for (const [name, part] of Object.entries(PARTS)) {
    writeFileSync(join(out, name), buildPart(mapping, part))
    console.log(`wrote ${join(out, name)}`)
  }
  const todo = (mapping.replace(/--[^\n]*/g, '').match(/'[^'\n]*TODO[^'\n]*'/g) ?? []).length
  if (todo > 0) console.log(`The mapping still has ${todo} TODO: the preview runs, the cutover refuses.`)
}
