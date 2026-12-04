/**
 * DEV ONLY (S2, Kevin 2026-12-04): the calibration screen's server side
 * (vite.smile-calibrate.config.ts). It serves the tooth model to the page,
 * reads the calibration, and writes it into faces.json, and nothing else:
 * the face named must be one already in the file, the setting is clamped to
 * the sliders' ranges (shared/smile/tune.ts), the faces' measurements stay
 * as they are. The dev server listens on this computer only.
 *
 * faces.json: { size, tune: { all, groups, faces }, faces: { <name>: { mouth, sclera } } }.
 * The first form kept a pixel tune on each face; migrateFacesJson turns it
 * into the relative one (a face's own setting where it had one).
 */
import { readFileSync, writeFileSync } from 'fs'
import { resolve } from 'path'
import type { Plugin } from 'vite'
import { NO_TUNE, relativeTune, sameTune, tuneSetOf, withScope, type TuneScope, type TuneSet } from '../shared/smile/tune'

export const FACES_JSON = resolve('src/renderer/src/assets/smile/faces/faces.json')
const MODEL = resolve('resources/teeth.glb')
export const TUNE_PATH = '/__smile/tune'
const SCOPES: readonly TuneScope[] = ['face', 'group', 'all', 'reset']

type Mouth = { left: number; right: number; top: number; bottom: number }
interface FacesFile { size: number; tune?: unknown; faces: Record<string, { mouth: Mouth; sclera: unknown; tune?: Record<string, number> }> }

const write = (data: unknown): string => JSON.stringify(data, null, 2) + '\n'

/** faces.json in the relative form: the shared setting first, then each face's measurements only. */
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
  const faces = Object.fromEntries(Object.entries(data.faces).map(([n, f]) => [n, { mouth: f.mouth, sclera: f.sclera }]))
  return write({ size: data.size, tune: set, faces })
}

/** faces.json with a setting saved (for one face, its group, or all; or a face's own removed); throws for a face the file does not have. */
export function withTune(json: string, scope: unknown, name: unknown, tune: unknown): { text: string; tune: TuneSet } {
  const data = JSON.parse(migrateFacesJson(json)) as FacesFile & { tune: TuneSet }
  if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(data.faces, name)) throw new Error('unknown face')
  if (typeof scope !== 'string' || !SCOPES.includes(scope as TuneScope)) throw new Error('unknown scope')
  const set = withScope(tuneSetOf(data.tune), scope as TuneScope, name, tune)
  return { text: write({ size: data.size, tune: set, faces: data.faces }), tune: set }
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
        if (path !== TUNE_PATH) return next()
        res.setHeader('Content-Type', 'application/json')
        if (req.method === 'GET') {
          res.end(JSON.stringify({ tune: (JSON.parse(migrateFacesJson(readFileSync(file, 'utf8'))) as { tune: TuneSet }).tune }))
          return
        }
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return }
        let body = ''
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 10_000) req.destroy() })
        req.on('end', () => {
          try {
            const { scope, name, tune } = JSON.parse(body) as { scope?: unknown; name?: unknown; tune?: unknown }
            const next = withTune(readFileSync(file, 'utf8'), scope, name, tune)
            writeFileSync(file, next.text)
            res.end(JSON.stringify({ tune: next.tune }))
          } catch (e) {
            res.statusCode = 400
            res.end(JSON.stringify({ error: String((e as Error).message) }))
          }
        })
      })
    },
  }
}
