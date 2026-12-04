/**
 * Smile preview v1 (Kevin, 2026-12-04): the one function that makes the
 * smile illustration's picture. Bottom up:
 *
 *   1. the mouth interior: dark, darker in the corners;
 *   2. the teeth: the tooth model Wivo owns (resources/teeth.glb), rendered
 *      off screen by three.js from the front with a perspective camera, one
 *      material per tooth in its shade (shared/smile/shade.ts) over the
 *      model's relief and shadowing, a missing tooth hidden; shaded toward the corners and under the lip;
 *   3. the face: an illustration with the mouth cut out (feathered 1-2 px by
 *      scripts/smile-faces.py), drawn over everything;
 *   4. the label, stamped inside the picture, so a screenshot or a forwarded
 *      PDF page still carries it.
 *
 * It returns a PNG data URL: the builder, the option cards and the PDF use
 * the same picture.
 *
 * The model's frame (Kevin): x across (the patient's right is -x), y up, z
 * toward the viewer, 1 unit about a central incisor's width. The face's mouth
 * opening (faces.gen.ts) is 4.7 units wide, and its upper lip at the middle
 * is at y 0.62, so the teeth fit every face with a scale and a move.
 *
 * Packaged builds run from file://, where an image from a file URL would
 * taint the canvas: the faces come inlined as data URLs (a lazy chunk each),
 * the model as bytes over IPC (teeth/teethModel.ts). Nothing runs between
 * pictures: no animation loop.
 */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { faceName, shadeLinear, type SmileFace, type SmileTooth } from '@shared/smile'
import { sharedModel } from '../../teeth/teethModel'
import { parseToothName } from '../../teeth/odontogram3dCore'
import { FACE_MOUTHS, FACE_SIZE } from './faces.gen'

/** The face's mouth opening, in model units. */
export const MOUTH_UNITS = 4.7
/** The upper lip's line at the middle, in model units. */
export const UPPER_LIP_Y = 0.62
/** The front of the central incisors (the plane the fit is made in). */
const FRONT_Z = 3.0
const FOV = 18
/** The teeth are rendered this much larger than the picture, then scaled down (smoother edges). */
const OVERSAMPLE = 1.5

export class SmileUnavailable extends Error {}

// Data URLs (config/dataUrl.ts): a face from a file:// URL would taint the canvas in the packaged app.
const FACES = import.meta.glob('../../../assets/smile/faces/*.webp', { query: '?dataurl', import: 'default' }) as Record<string, () => Promise<string>>

const faceImages = new Map<string, Promise<HTMLImageElement>>()
function faceImage(name: string): Promise<HTMLImageElement> {
  let p = faceImages.get(name)
  if (!p) {
    const load = Object.entries(FACES).find(([path]) => path.endsWith(`/${name}.webp`))?.[1]
    if (!load) return Promise.reject(new SmileUnavailable(`no face ${name}`))
    p = load().then(async url => {
      const img = new Image()
      img.src = url
      await img.decode()
      return img
    })
    p.catch(() => faceImages.delete(name))
    // Two faces at most stay decoded (the one in use and the last one).
    if (faceImages.size >= 2) faceImages.delete(faceImages.keys().next().value as string)
    faceImages.set(name, p)
  }
  return p
}

interface Stage {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  teeth: Map<number, THREE.Mesh>
}

let stage: Promise<Stage> | null = null

function makeStage(): Promise<Stage> {
  stage ??= (async () => {
    const model = await sharedModel()
    if (!model) throw new SmileUnavailable('no tooth model')
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), antialias: true, alpha: true, preserveDrawingBuffer: true })
    } catch {
      throw new SmileUnavailable('no WebGL')
    }
    renderer.setPixelRatio(1)
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.15
    renderer.outputColorSpace = THREE.SRGBColorSpace
    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    // Light from the front and above, as a face is lit; a little fill from below.
    const key = new THREE.DirectionalLight(0xffffff, 1.6)
    key.position.set(0.5, 4, 10)
    const fill = new THREE.DirectionalLight(0xfff4e8, 0.35)
    fill.position.set(0, -3, 8)
    scene.add(key, fill)
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100)
    const root = model.clone(true)
    const teeth = new Map<number, THREE.Mesh>()
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      const mat = (o.material as THREE.MeshStandardMaterial).clone()
      o.material = mat
      const fdi = parseToothName(o.name)
      if (fdi !== null) {
        teeth.set(fdi, o)
        // The shade is the tooth's colour: the model's own colour texture goes,
        // its relief (normal map) and its shadowing (occlusion) stay.
        mat.map = null
        // Enamel is no metal: the model's metal channel would darken every shade.
        mat.metalnessMap = null
        mat.metalness = 0
      }
    })
    scene.add(root)
    return { renderer, scene, camera, teeth }
  })()
  stage.catch(() => { stage = null })
  return stage
}

export interface SmileRequest {
  face: SmileFace
  teeth: readonly SmileTooth[]
  /** The picture's width and height in pixels. */
  size: number
  /** The label stamped inside the picture. */
  stamp: string
}

/** Where the face's mouth puts the model: pixels per unit, and the pixel of the model's x 0 and the lip's line. */
export function fitOf(name: string): { scale: number; cx: number; lipY: number } {
  const m = FACE_MOUTHS[name]
  if (!m) throw new SmileUnavailable(`no mouth for ${name}`)
  return { scale: (m.right - m.left) / MOUTH_UNITS, cx: (m.left + m.right) / 2, lipY: m.top }
}

function renderTeeth(s: Stage, name: string, teeth: readonly SmileTooth[], px: number): HTMLCanvasElement {
  const { scale, cx, lipY } = fitOf(name)
  const units = FACE_SIZE / scale
  const half = FACE_SIZE / 2
  const x = (half - cx) / scale
  const y = UPPER_LIP_Y - (half - lipY) / scale
  const dist = units / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  s.camera.position.set(x, y, FRONT_Z + dist)
  s.camera.lookAt(x, y, FRONT_Z)
  s.camera.near = Math.max(0.1, dist - 4)
  s.camera.far = dist + 12
  s.camera.updateProjectionMatrix()

  const byFdi = new Map(teeth.map(t => [t.fdi, t]))
  for (const [fdi, mesh] of s.teeth) {
    const t = byFdi.get(fdi)
    mesh.visible = !!t?.shown
    if (!t?.shown) continue
    const c = shadeLinear(t.shade)
    ;(mesh.material as THREE.MeshStandardMaterial).color.setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace)
  }
  s.renderer.setSize(px, px, false)
  s.renderer.render(s.scene, s.camera)
  return s.renderer.domElement
}

let queue: Promise<unknown> = Promise.resolve()

/** The picture, as a PNG data URL. One at a time (one renderer). Rejects with SmileUnavailable when this computer cannot draw it. */
export function renderSmile(r: SmileRequest): Promise<string> {
  const run = queue.then(() => draw(r))
  queue = run.catch(() => undefined)
  return run
}

async function draw(r: SmileRequest): Promise<string> {
  const name = faceName(r.face)
  const [s, face] = await Promise.all([makeStage(), faceImage(name)])
  const m = FACE_MOUTHS[name]
  const k = r.size / FACE_SIZE
  const out = document.createElement('canvas')
  out.width = r.size
  out.height = r.size
  const ctx = out.getContext('2d')
  if (!ctx) throw new SmileUnavailable('no 2D canvas')
  ctx.scale(k, k)

  // 1. The mouth interior, darker toward the corners.
  const w = m.right - m.left
  const h = m.bottom - m.top
  const mx = (m.left + m.right) / 2
  const my = (m.top + m.bottom) / 2
  const inside = ctx.createRadialGradient(mx, my, 2, mx, my, w * 0.55)
  inside.addColorStop(0, '#4a1f22')
  inside.addColorStop(0.55, '#2a0e10')
  inside.addColorStop(1, '#0d0405')
  ctx.fillStyle = inside
  ctx.fillRect(m.left - 6, m.top - 6, w + 12, h + 12)

  // 2. The teeth, then their shading (on the teeth only).
  const teeth = renderTeeth(s, name, r.teeth, Math.round(FACE_SIZE * OVERSAMPLE))
  const layer = document.createElement('canvas')
  layer.width = FACE_SIZE
  layer.height = FACE_SIZE
  const lc = layer.getContext('2d')
  if (!lc) throw new SmileUnavailable('no 2D canvas')
  lc.drawImage(teeth, 0, 0, FACE_SIZE, FACE_SIZE)
  lc.globalCompositeOperation = 'source-atop'
  const corners = lc.createLinearGradient(m.left, 0, m.right, 0)
  corners.addColorStop(0, 'rgba(18,6,6,0.78)')
  corners.addColorStop(0.2, 'rgba(18,6,6,0.32)')
  corners.addColorStop(0.36, 'rgba(18,6,6,0)')
  corners.addColorStop(0.64, 'rgba(18,6,6,0)')
  corners.addColorStop(0.8, 'rgba(18,6,6,0.32)')
  corners.addColorStop(1, 'rgba(18,6,6,0.78)')
  lc.fillStyle = corners
  lc.fillRect(0, 0, FACE_SIZE, FACE_SIZE)
  const lip = lc.createLinearGradient(0, m.top, 0, m.top + h * 0.22)
  lip.addColorStop(0, 'rgba(30,10,10,0.38)')
  lip.addColorStop(1, 'rgba(30,10,10,0)')
  lc.fillStyle = lip
  lc.fillRect(0, m.top - 4, FACE_SIZE, h * 0.22 + 4)
  ctx.drawImage(layer, 0, 0)

  // 3. The face over everything: only the mouth opening shows what is behind.
  ctx.drawImage(face, 0, 0, FACE_SIZE, FACE_SIZE)

  // 4. The label, inside the picture.
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const fs = Math.max(10, Math.round(r.size * 0.026))
  ctx.font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`
  const tw = Math.min(ctx.measureText(r.stamp).width, r.size - 16)
  const pad = Math.round(fs * 0.45)
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.fillRect(r.size - tw - pad * 2 - 6, r.size - fs - pad * 2 - 6, tw + pad * 2, fs + pad * 2)
  ctx.fillStyle = '#1f2937'
  ctx.textBaseline = 'top'
  ctx.fillText(r.stamp, r.size - tw - pad - 6, r.size - fs - pad - 6, r.size - 16)

  return out.toDataURL('image/png')
}
