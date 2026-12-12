/**
 * DEV ONLY (S2, Kevin 2026-12-04): the calibration screen's server side
 * (vite.smile-calibrate.config.ts). It serves the tooth model to the page,
 * reads the calibration and the display brightness, and writes them into
 * faces.json, and nothing else: the face named must be one already in the
 * file, every number is clamped to its slider's range (shared/smile/tune.ts,
 * shade.ts), the faces' measurements stay as they are. The dev server
 * listens on this computer only.
 *
 * faces.json: { size, tune: { all, groups, faces }, display: { lift }, crop: { top, bottom, width }, faces: { <name>: { mouth } } }.
 * The first form kept a pixel tune on each face; migrateFacesJson turns it
 * into the relative one (a face's own setting where it had one). A face's
 * sclera (measured once, for a calibration no longer used) is dropped.
 */
import { readFileSync, writeFileSync } from 'fs'
import { resolve } from 'path'
import type { Plugin } from 'vite'
import { NO_TUNE, relativeTune, sameTune, tuneSetOf, withScope, type TuneScope, type TuneSet } from '../shared/smile/tune'
import { displayOf, type ShadeDisplay } from '../shared/smile/shade'
import { cropOf, type SmileCrop } from '../shared/smile/crop'

export const FACES_JSON = resolve('src/renderer/src/assets/smile/faces/faces.json')
const MODEL = resolve('resources/teeth.glb')
export const TUNE_PATH = '/__smile/tune'
export const DISPLAY_PATH = '/__smile/display'
export const CROP_PATH = '/__smile/crop'
const SCOPES: readonly TuneScope[] = ['face', 'group', 'all', 'reset']

type Mouth = { left: number; right: number; top: number; bottom: number }
interface FacesFile { size: number; tune?: unknown; display?: unknown; crop?: unknown; faces: Record<string, { mouth: Mouth; tune?: Record<string, number> }> }
type Current = FacesFile & { tune: TuneSet; display: ShadeDisplay; crop: SmileCrop }

const write = (data: unknown): string => JSON.stringify(data, null, 2) + '\n'

/** faces.json in the relative form: the shared setting, the display brightness, then each face's mouth only. */
export function migrateFacesJson(json: string): string {
  const data = JSON.parse(json) as FacesFile
  let set: TuneSet
  if (data.tune) set = tuneSetOf(data.tune)
  else {
    set = { all: { ...NO_TUNE }, groups: {}, faces: {} }
    for (const [name, f] of Object.entries(data.faces)) {
      if (!f.tune) continue
      const t = relativeTune(f.tune, f.mouth)
      if (!sameTune(t, NO_TUNE)) set.faces[name] = t
    }
  }
  const faces = Object.fromEntries(Object.entries(data.faces).map(([n, f]) => [n, { mouth: f.mouth }]))
  return write({ size: data.size, tune: set, display: displayOf(data.display), crop: cropOf(data.crop), faces })
}

/** faces.json with a setting saved (for one face, its group, or all; or a face's own removed); throws for a face the file does not have. */
export function withTune(json: string, scope: unknown, name: unknown, tune: unknown): { text: string; tune: TuneSet } {
  const data = JSON.parse(migrateFacesJson(json)) as Current
  if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(data.faces, name)) throw new Error('unknown face')
  if (typeof scope !== 'string' || !SCOPES.includes(scope as TuneScope)) throw new Error('unknown scope')
  const set = withScope(tuneSetOf(data.tune), scope as TuneScope, name, tune)
  return { text: write({ size: data.size, tune: set, display: data.display, crop: data.crop, faces: data.faces }), tune: set }
}

/** faces.json with the display brightness saved (clamped); the rest as it was. */
export function withDisplay(json: string, display: unknown): { text: string; display: ShadeDisplay } {
  const data = JSON.parse(migrateFacesJson(json)) as Current
  const d = displayOf(display)
  return { text: write({ size: data.size, tune: data.tune, display: d, crop: data.crop, faces: data.faces }), display: d }
}

/** faces.json with the framing saved (clamped); the rest as it was. */
export function withCrop(json: string, crop: unknown): { text: string; crop: SmileCrop } {
  const data = JSON.parse(migrateFacesJson(json)) as Current
  const c = cropOf(crop)
  return { text: write({ size: data.size, tune: data.tune, display: data.display, crop: c, faces: data.faces }), crop: c }
}

/** A POST's JSON body (at most 10 kB). */
function bodyOf(req: import('http').IncomingMessage, then: (body: Record<string, unknown>) => void, fail: (e: unknown) => void): void {
  let body = ''
  req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 10_000) req.destroy() })
  req.on('end', () => {
    try { then(JSON.parse(body) as Record<string, unknown>) } catch (e) { fail(e) }
  })
}

export function smileCalibratePlugin(file = FACES_JSON): Plugin {
  return {
    name: 'wivo-smile-calibrate',
    apply: 'serve',
    configureServer(server) {
      // A file still in the first form is turned into the relative one once, on start.
      const was = readFileSync(file, 'utf8')
      const now = migrateFacesJson(was)
      if (now !== was) writeFileSync(file, now)
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0]
        if (path === '/teeth.glb' && req.method === 'GET') {
          res.setHeader('Content-Type', 'model/gltf-binary')
          res.end(readFileSync(MODEL))
          return
        }
        if (path !== TUNE_PATH && path !== DISPLAY_PATH && path !== CROP_PATH) return next()
        res.setHeader('Content-Type', 'application/json')
        const fail = (e: unknown) => { res.statusCode = 400; res.end(JSON.stringify({ error: String((e as Error).message) })) }
        if (req.method === 'GET') {
          const now = JSON.parse(migrateFacesJson(readFileSync(file, 'utf8'))) as Current
          res.end(JSON.stringify({ tune: now.tune, display: now.display, crop: now.crop }))
          return
        }
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return }
        bodyOf(req, b => {
          if (path === DISPLAY_PATH) {
            const next = withDisplay(readFileSync(file, 'utf8'), b.display)
            writeFileSync(file, next.text)
            res.end(JSON.stringify({ display: next.display }))
            return
          }
          if (path === CROP_PATH) {
            const next = withCrop(readFileSync(file, 'utf8'), b.crop)
            writeFileSync(file, next.text)
            res.end(JSON.stringify({ crop: next.crop }))
            return
          }
          const next = withTune(readFileSync(file, 'utf8'), b.scope, b.name, b.tune)
          writeFileSync(file, next.text)
          res.end(JSON.stringify({ tune: next.tune }))
        }, fail)
      })
    },
  }
}
