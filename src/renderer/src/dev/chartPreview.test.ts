/** The chart preview is dev only: no build names its page, and no app code imports it. */
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(__dirname, '../../../..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(p) ? [p] : []
  })
}

describe('the chart preview stays out of every build', () => {
  it('the app and the phone name their own pages, never chart-preview.html', () => {
    expect(read('electron.vite.config.ts')).not.toMatch(/chart-preview/)
    expect(read('vite.mobile.config.ts')).not.toMatch(/chart-preview/)
    // The Network preview (made-up data, no server) too.
    for (const cfg of ['electron.vite.config.ts', 'vite.mobile.config.ts']) expect(read(cfg)).not.toMatch(/network-preview|previewNetwork|job-preview|jobPreview|previewFetch|previewAuth|connect-preview|connectPreview|plan-preview|planPreview|previewPlan/)
    expect(read('electron.vite.config.ts')).toMatch(/index: resolve\('src\/renderer\/index\.html'\)/)
  })

  it('no app code imports the preview', () => {
    const src = join(ROOT, 'src/renderer/src')
    const importers = files(src).filter(f => !f.includes(`${join('src', 'dev')}`) && /dev\/(chartPreview|networkPreview|previewNetwork|previewSettings|previewPatient|jobPreview|previewFetch|previewAuth|connectPreview|planPreview|previewPlan)/.test(readFileSync(f, 'utf8')))
    expect(importers).toEqual([])
  })
})
