/**
 * S2 (Kevin, 2026-12-04): the smile calibration screen is for this computer
 * only. Its server writes the calibration and the display brightness into
 * faces.json and nothing else,
 * migrates the first (pixel) form to the relative one, and there is no build
 * of it.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import config from '../vite.smile-calibrate.config'
import { FACES_JSON, migrateFacesJson, withCrop, withDisplay, withTune } from './smileCalibrate'
import { DEFAULT_DISPLAY, DISPLAY_LIMITS } from '../shared/smile/shade'
import { NO_TUNE } from '../shared/smile/tune'
import { CROP_LIMITS, DEFAULT_CROP } from '../shared/smile/crop'

const ROOT = join(__dirname, '..')
const json = readFileSync(FACES_JSON, 'utf8')
const run = (command: 'serve' | 'build') => (config as (e: { command: string; mode: string }) => unknown)({ command, mode: 'development' })
const T = { scale: 93, x: -1.5, y: 6, lip: 2.5 }

describe('the smile calibration screen', () => {
  it('serves on this computer only and is never built', () => {
    expect(() => run('build')).toThrow(/never built/)
    const c = run('serve') as { server: { host: string; strictPort: boolean } }
    expect(c.server.host).toBe('127.0.0.1')
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    expect(pkg.scripts['smile:calibrate']).toBe('vite --config vite.smile-calibrate.config.ts')
    for (const f of ['electron.vite.config.ts', 'vite.mobile.config.ts']) expect(readFileSync(join(ROOT, f), 'utf8'), f).not.toMatch(/smile-calibrate|smileCalibrate/)
  })

  it('faces.json is in the relative form, and stays as it is when read and written again', () => {
    const data = JSON.parse(json)
    expect(data.tune).toBeDefined()
    expect(data.display).toEqual({ lift: expect.any(Number) })
    for (const f of Object.values(data.faces) as object[]) expect(Object.keys(f)).toEqual(['mouth'])
    expect(migrateFacesJson(json)).toBe(json)
  })

  it('a save changes the calibration and nothing of the faces’ measurements', () => {
    const before = JSON.parse(json)
    for (const scope of ['all', 'group', 'face', 'reset'] as const) {
      const { text } = withTune(json, scope, 'male-40-tone3', T)
      const after = JSON.parse(text)
      expect(after.faces).toEqual(before.faces)
      expect(after.size).toBe(before.size)
      expect(after.display).toEqual(before.display)
    }
    expect(withTune(json, 'all', 'male-40-tone3', T).tune).toEqual({ all: T, groups: {}, faces: {} })
    expect(withTune(json, 'group', 'male-40-tone3', T).tune.groups['male-40']).toEqual(T)
    expect(withTune(json, 'face', 'male-40-tone3', T).tune.faces['male-40-tone3']).toEqual(T)
  })

  it('the display brightness: saved clamped, and nothing else changes', () => {
    const before = JSON.parse(json)
    const { text, display } = withDisplay(json, { lift: 33.33 })
    expect(display).toEqual({ lift: 33.3 })
    const after = JSON.parse(text)
    expect(after.display).toEqual({ lift: 33.3 })
    expect(after.tune).toEqual(before.tune)
    expect(after.faces).toEqual(before.faces)
    expect(withDisplay(json, { lift: 500 }).display.lift).toBe(DISPLAY_LIMITS.lift[1])
    expect(withDisplay(json, 'nonsense').display).toEqual(DEFAULT_DISPLAY)
  })

  it('the framing: kept in faces.json, saved clamped, and nothing else changes; the other saves leave it as it is', () => {
    const before = JSON.parse(json)
    expect(before.crop).toEqual(DEFAULT_CROP)
    const { text, crop } = withCrop(json, { top: 80, bottom: 65.55, width: 400 })
    expect(crop).toEqual({ top: 80, bottom: 65.6, width: CROP_LIMITS.width[1] })
    const after = JSON.parse(text)
    expect(after.crop).toEqual(crop)
    expect(after.tune).toEqual(before.tune)
    expect(after.display).toEqual(before.display)
    expect(after.faces).toEqual(before.faces)
    expect(withCrop(json, 'nonsense').crop).toEqual(DEFAULT_CROP)
    const custom = withCrop(json, { top: 80, bottom: 65, width: 180 }).text
    expect(JSON.parse(withTune(custom, 'all', 'male-40-tone3', T).text).crop).toEqual({ top: 80, bottom: 65, width: 180 })
    expect(JSON.parse(withDisplay(custom, { lift: 30 }).text).crop).toEqual({ top: 80, bottom: 65, width: 180 })
    expect(migrateFacesJson(custom)).toBe(custom)
  })

  it('refuses a face the file does not have, or another kind of save; clamps the numbers', () => {
    expect(() => withTune(json, 'face', 'nobody', NO_TUNE)).toThrow('unknown face')
    expect(() => withTune(json, 'face', '__proto__', NO_TUNE)).toThrow('unknown face')
    expect(() => withTune(json, 'face', 7, NO_TUNE)).toThrow('unknown face')
    expect(() => withTune(json, 'everything', 'male-40-tone3', NO_TUNE)).toThrow('unknown scope')
    expect(withTune(json, 'all', 'male-40-tone3', { scale: 500, x: 0, y: 0, lip: 0 }).tune.all.scale).toBe(130)
  })

  it('the first form: a face’s pixel tune becomes its own relative setting; untouched faces get none', () => {
    const v1 = {
      size: 512,
      faces: {
        'female-40-tone1': { mouth: { left: 151, right: 365, top: 279, bottom: 341 }, sclera: null, tune: { scale: 0.79, x: 0, y: 6.5, lip: 1 } },
        'male-40-tone3': { mouth: { left: 146, right: 373, top: 285, bottom: 341 }, sclera: null, tune: { scale: 1, x: 0, y: 0, lip: 0 } },
      },
    }
    const out = JSON.parse(migrateFacesJson(JSON.stringify(v1)))
    expect(out.tune).toEqual({ all: NO_TUNE, groups: {}, faces: { 'female-40-tone1': { scale: 79, x: 0, y: 10.5, lip: 1.6 } } })
    expect(out.faces['female-40-tone1']).toEqual({ mouth: v1.faces['female-40-tone1'].mouth })
    expect(out.display).toEqual(DEFAULT_DISPLAY)
  })
})
