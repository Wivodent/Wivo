/**
 * S2 (Kevin, 2026-12-04): the smile calibration screen is for this computer
 * only. Its server writes one face's tune into faces.json and nothing else,
 * and there is no build of it.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import config from '../vite.smile-calibrate.config'
import { FACES_JSON, withTune } from './smileCalibrate'
import { NO_TUNE, TUNE_LIMITS, tuneOf } from '../shared/smile/tune'

const ROOT = join(__dirname, '..')
const json = readFileSync(FACES_JSON, 'utf8')
const run = (command: 'serve' | 'build') => (config as (e: { command: string; mode: string }) => unknown)({ command, mode: 'development' })

describe('the smile calibration screen', () => {
  it('serves on this computer only and is never built', () => {
    expect(() => run('build')).toThrow(/never built/)
    const c = run('serve') as { server: { host: string; strictPort: boolean } }
    expect(c.server.host).toBe('127.0.0.1')
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> }
    expect(pkg.scripts['smile:calibrate']).toBe('vite --config vite.smile-calibrate.config.ts')
    // No build of the app or the phone app takes the page in.
    for (const f of ['electron.vite.config.ts', 'vite.mobile.config.ts']) expect(readFileSync(join(ROOT, f), 'utf8'), f).not.toMatch(/smile-calibrate|smileCalibrate/)
  })

  it('Save changes that face’s tune and nothing else in faces.json', () => {
    const { text, tune } = withTune(json, 'male-40-tone3', { scale: 1.07, x: -3.5, y: 2, lip: 1.25 })
    expect(tune).toEqual({ scale: 1.07, x: -3.5, y: 2, lip: 1.25 })
    const before = JSON.parse(json)
    const after = JSON.parse(text)
    expect(after.faces['male-40-tone3'].tune).toEqual(tune)
    after.faces['male-40-tone3'].tune = before.faces['male-40-tone3'].tune
    expect(after).toEqual(before)
  })

  it('the file round-trips unchanged (the script writes it as the screen does): a save changes only its own lines', () => {
    const name = Object.keys(JSON.parse(json).faces)[0]
    expect(withTune(json, name, JSON.parse(json).faces[name].tune).text).toBe(json)
  })

  it('refuses a face the file does not have; clamps what is out of range; ignores what is not a number', () => {
    expect(() => withTune(json, 'nobody', NO_TUNE)).toThrow('unknown face')
    expect(() => withTune(json, '__proto__', NO_TUNE)).toThrow('unknown face')
    expect(() => withTune(json, 7, NO_TUNE)).toThrow('unknown face')
    expect(tuneOf({ scale: 9, x: -99, y: 'down', lip: Number.NaN, extra: 1 })).toEqual({ scale: TUNE_LIMITS.scale[1], x: TUNE_LIMITS.x[0], y: 0, lip: 0 })
    expect(tuneOf(null)).toEqual(NO_TUNE)
  })
})
