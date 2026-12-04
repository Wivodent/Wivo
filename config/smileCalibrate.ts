/**
 * DEV ONLY (S2, Kevin 2026-12-04): the calibration screen's server side
 * (vite.smile-calibrate.config.ts). It serves the tooth model to the page and
 * writes one face's tune into faces.json, and nothing else: the face must be
 * one already in the file, the tune is clamped to the sliders' ranges
 * (shared/smile/tune.ts), the rest of the file stays as it is. The dev
 * server listens on this computer only.
 */
import { readFileSync, writeFileSync } from 'fs'
import { resolve } from 'path'
import type { Plugin } from 'vite'
import { tuneOf, type FaceTune } from '../shared/smile/tune'

export const FACES_JSON = resolve('src/renderer/src/assets/smile/faces/faces.json')
const MODEL = resolve('resources/teeth.glb')
export const TUNE_PATH = '/__smile/tune'

/** faces.json with one face's tune replaced; throws for a face the file does not have. */
export function withTune(json: string, name: unknown, tune: unknown): { text: string; tune: FaceTune } {
  const data = JSON.parse(json) as { faces: Record<string, { tune?: FaceTune }> }
  if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(data.faces, name)) throw new Error('unknown face')
  const t = tuneOf(tune)
  data.faces[name].tune = t
  return { text: JSON.stringify(data, null, 2) + '\n', tune: t }
}

export function smileCalibratePlugin(file = FACES_JSON): Plugin {
  return {
    name: 'wivo-smile-calibrate',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0]
        if (path === '/teeth.glb' && req.method === 'GET') {
          res.setHeader('Content-Type', 'model/gltf-binary')
          res.end(readFileSync(MODEL))
          return
        }
        if (path !== TUNE_PATH) return next()
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return }
        let body = ''
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 10_000) req.destroy() })
        req.on('end', () => {
          try {
            const { name, tune } = JSON.parse(body) as { name?: unknown; tune?: unknown }
            const next = withTune(readFileSync(file, 'utf8'), name, tune)
            writeFileSync(file, next.text)
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ tune: next.tune }))
          } catch (e) {
            res.statusCode = 400
            res.end(String((e as Error).message))
          }
        })
      })
    },
  }
}
