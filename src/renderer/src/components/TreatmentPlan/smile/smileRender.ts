/**
 * Smile preview (Kevin, 2026-12-04; S1 and S2 the same day): the one
 * function that makes the smile illustration's picture. Bottom up:
 *
 *   1. the mouth interior: dark, darker in the corners;
 *   2. the teeth: the tooth model Wivo owns (resources/teeth.glb), rendered
 *      off screen by three.js from the front, antialiased and oversampled:
 *      - enamel: a physical material with a clear coat and low roughness, a
 *        neutral studio environment for reflections and a key light from
 *        above the front, so each tooth carries a visible highlight;
 *      - colour: the shade as shown (shared/smile/shade.ts displayLab, the
 *        display brightness in faces.json): the same colour as its chip,
 *        the same on every face. Nothing is taken from the face's picture:
 *        no exposure or white balance per face (the picture is drawn as it
 *        is, its background included). Lab to sRGB is converted once: the
 *        vertex colours are linear light and the renderer's sRGB output
 *        encodes them; no tone mapping, and the light is set so a front
 *        tooth in full light comes out at its shown colour (LIGHT);
 *      - the incisal third a little translucent and bluish-grey, the
 *        cervical third warmer (the item's Incisal and Cervical shades when
 *        it has them); the teeth darker toward the back (the buccal corridor);
 *   3. the shadows, on the teeth only, at half strength (Kevin, 2026-12-04):
 *      the model's ambient occlusion, soft occlusion between the teeth (from
 *      their own outline), a soft shadow under the upper lip;
 *   4. a very light blur and grain, so the teeth are as soft as the photo;
 *   5. the face: an illustration with the mouth cut out, over everything;
 *   6. the label, stamped inside the picture, so a screenshot or a forwarded
 *      PDF page still carries it.
 *
 * The teeth sit by each face's own mouth box and its calibration
 * (faceData.ts, faces.json). The picture is then cut to the lower face, no
 * eyes (shared/smile/crop.ts, relative to the mouth box; Kevin, 2026-12-09).
 * It returns a PNG data URL: the builder, the option cards, the second screen
 * and the PDF use the same picture.
 *
 * The model's frame: x across (the patient's right is -x; x 0 the midline
 * between 11 and 21), y up, z toward the viewer, 1 unit about a central
 * incisor's width. The mouth opening is MOUTH_UNITS wide, its upper lip at
 * the middle at UPPER_LIP_Y.
 *
 * Packaged builds run from file://, where an image from a file URL would
 * taint the canvas: the faces come inlined as data URLs (a lazy chunk each),
 * the model as bytes over IPC (teeth/teethModel.ts). Nothing runs between
 * pictures: no animation loop.
 */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { cervicalOf, cropBox, faceName, incisalOf, labToLinear, shadeDisplayLab, type Lab, type ShadeDisplay, type SmileCrop, type SmileFace, type SmileTooth } from '@shared/smile'
import { sharedModel } from '../../teeth/teethModel'
import { parseToothName } from '../../teeth/odontogram3dCore'
import { CROP, FACES, FACE_SIZE, SHADE_DISPLAY, type FaceData, type FaceTune } from './faceData'

export { FACE_SIZE }

/** The face's mouth opening, in model units. */
export const MOUTH_UNITS = 4.7
/** The upper lip's line at the middle, in model units. */
export const UPPER_LIP_Y = 0.62
/** The front of the central incisors (the plane the fit is made in). */
const FRONT_Z = 3.0
const FOV = 18
/** The teeth are rendered this much larger than the picture, then scaled down (smoother edges). */
const OVERSAMPLE = 2
/**
 * The light's strength (every light and the environment alike): set so the
 * lit enamel of a front tooth comes out at its shown lightness (measured on
 * the rendered picture). No tone mapping: the colour is not bent.
 */
const LIGHT = 0.2
/** The shadows at half the strength they had (Kevin, 2026-12-04): the model's occlusion, between the teeth, under the lip. */
const AO_MAP = 0.425
const OCCLUSION = 0.275
const LIP_SHADOW = 0.25
/** The clinical crown's height in model units, upper and lower: the thirds are of it. */
const CROWN = { upper: 1.25, lower: 1.0 }

export class SmileUnavailable extends Error {}

// Data URLs (config/dataUrl.ts): a face from a file:// URL would taint the canvas in the packaged app.
const FACE_FILES = import.meta.glob('../../../assets/smile/faces/*.webp', { query: '?dataurl', import: 'default' }) as Record<string, () => Promise<string>>

const faceImages = new Map<string, Promise<HTMLImageElement>>()
function faceImage(name: string): Promise<HTMLImageElement> {
  let p = faceImages.get(name)
  if (!p) {
    const load = Object.entries(FACE_FILES).find(([path]) => path.endsWith(`/${name}.webp`))?.[1]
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

/** Per vertex, fixed for the model: where it is on its crown (0 the incisal edge, 1 the neck) and how far back (0..1, 1 the front). */
interface ToothGeo { third: Float32Array; front: Float32Array; colors: THREE.BufferAttribute }

interface Stage {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  teeth: Map<number, { mesh: THREE.Mesh; geo: ToothGeo }>
}

let stage: Promise<Stage> | null = null

const smooth = (e0: number, e1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

function toothGeo(mesh: THREE.Mesh, fdi: number): ToothGeo {
  // Its own geometry: the 3D chart shares the model's, and must not get these colours.
  mesh.geometry = mesh.geometry.clone()
  mesh.updateWorldMatrix(true, false)
  const pos = mesh.geometry.getAttribute('position')
  const n = pos.count
  const v = new THREE.Vector3()
  const ys = new Float32Array(n)
  const zs = new Float32Array(n)
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
    ys[i] = v.y
    zs[i] = v.z
    lo = Math.min(lo, v.y)
    hi = Math.max(hi, v.y)
  }
  const upper = Math.floor(fdi / 10) <= 2
  const third = new Float32Array(n)
  const front = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    third[i] = upper ? Math.min(1, (ys[i] - lo) / CROWN.upper) : Math.min(1, (hi - ys[i]) / CROWN.lower)
    // The buccal corridor: the teeth further back are darker.
    front[i] = 0.42 + 0.58 * smooth(-1.6, 2.8, zs[i])
  }
  const colors = new THREE.BufferAttribute(new Float32Array(n * 4), 4)
  mesh.geometry.setAttribute('color', colors)
  return { third, front, colors }
}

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
    renderer.toneMapping = THREE.NoToneMapping
    renderer.outputColorSpace = THREE.SRGBColorSpace
    const scene = new THREE.Scene()
    // A neutral studio for the reflections in the clear coat.
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    // The key light from above the front, as a face is lit: it puts the highlight on each tooth. A little fill from below.
    const key = new THREE.DirectionalLight(0xffffff, 3 * LIGHT)
    key.position.set(0.5, 1.8, 9)
    const fill = new THREE.DirectionalLight(0xfff4e8, 0.3 * LIGHT)
    fill.position.set(0, -3, 8)
    scene.add(key, fill)
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100)
    const root = model.clone(true)
    root.updateMatrixWorld(true)
    const teeth = new Map<number, { mesh: THREE.Mesh; geo: ToothGeo }>()
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      const was = o.material as THREE.MeshStandardMaterial
      const fdi = parseToothName(o.name)
      if (fdi === null) { o.material = was.clone(); return }
      // Enamel: the model's colour, metal and roughness maps go (they made it matte); its relief and occlusion stay.
      o.material = new THREE.MeshPhysicalMaterial({
        color: 0xffffff, vertexColors: true, transparent: true,
        normalMap: was.normalMap ?? null, normalScale: was.normalScale?.clone() ?? new THREE.Vector2(1, 1),
        aoMap: was.aoMap ?? null, aoMapIntensity: AO_MAP,
        metalness: 0, roughness: 0.32, ior: 1.62, specularIntensity: 1,
        clearcoat: 1, clearcoatRoughness: 0.2, envMapIntensity: 0.8 * LIGHT,
      })
      teeth.set(fdi, { mesh: o, geo: toothGeo(o, fdi) })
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
  /** The picture's width in pixels (its height follows the framing, landscape). */
  size: number
  /** The label stamped inside the picture. */
  stamp: string
  /** DEV ONLY (the calibration screen): this tune instead of the face's saved one. */
  tune?: FaceTune
  /** DEV ONLY (the calibration screen): this display brightness instead of the saved one. */
  display?: ShadeDisplay
  /** DEV ONLY (the calibration screen): this framing instead of the saved one; null: the whole face, `size` wide and high. */
  crop?: SmileCrop | null
}

export function faceDataOf(name: string): FaceData {
  const d = FACES[name]
  if (!d) throw new SmileUnavailable(`no data for ${name}`)
  return d
}

/**
 * Where the face's mouth puts the model: pixels per unit, the pixel of the
 * model's x 0, the pixel the model's lip line is put at, and the lip line
 * itself (where the shadow under the upper lip starts). The tune is relative
 * to the face's own mouth box (shared/smile/tune.ts): scale in % of the size
 * the mouth's width gives, x in % of its width, the lip line and y in % of
 * its height.
 */
export function fitOf(name: string, tune?: FaceTune): { scale: number; cx: number; lipY: number; lipLine: number } {
  const d = faceDataOf(name)
  const t = tune ?? d.tune
  const m = d.mouth
  const w = m.right - m.left
  const h = m.bottom - m.top
  const lipLine = m.top + (t.lip / 100) * h
  return { scale: (w / MOUTH_UNITS) * (t.scale / 100), cx: (m.left + m.right) / 2 + (t.x / 100) * w, lipY: lipLine + (t.y / 100) * h, lipLine }
}

/** Linear RGB of a Lab colour. */
const lin = (l: Lab): [number, number, number] => labToLinear(l)

function paintTooth(geo: ToothGeo, t: SmileTooth, display: ShadeDisplay): void {
  const baseLab = shadeDisplayLab(t.shade, display)
  const base = lin(baseLab)
  const inc = lin(t.incisal ? shadeDisplayLab(t.incisal, display) : incisalOf(baseLab))
  const cer = lin(t.cervical ? shadeDisplayLab(t.cervical, display) : cervicalOf(baseLab))
  const c = geo.colors.array as Float32Array
  for (let i = 0; i < geo.third.length; i++) {
    const th = geo.third[i]
    const toInc = 1 - smooth(0, 0.36, th)
    const toCer = smooth(0.6, 1, th)
    const f = geo.front[i]
    for (let k = 0; k < 3; k++) {
      const mid = base[k] + (inc[k] - base[k]) * toInc
      c[i * 4 + k] = (mid + (cer[k] - mid) * toCer) * f
    }
    // The incisal edge a little translucent: the dark mouth shows through it.
    c[i * 4 + 3] = 1 - 0.14 * (1 - smooth(0, 0.22, th))
  }
  geo.colors.needsUpdate = true
}

function renderTeeth(s: Stage, name: string, teeth: readonly SmileTooth[], px: number, tune: FaceTune | undefined, display: ShadeDisplay): HTMLCanvasElement {
  const { scale, cx, lipY } = fitOf(name, tune)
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
  for (const [fdi, { mesh, geo }] of s.teeth) {
    const t = byFdi.get(fdi)
    mesh.visible = !!t?.shown
    if (t?.shown) paintTooth(geo, t, display)
  }
  s.renderer.setSize(px, px, false)
  s.renderer.render(s.scene, s.camera)
  return s.renderer.domElement
}

/** A small, fixed random sequence (the same picture for the same teeth: the grain does not flicker between renders). */
function grainOf(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * The shadows on the teeth only, then the grain: soft occlusion where a tooth
 * meets its neighbour or the dark (from the teeth's own outline, blurred), the
 * shadow under the upper lip, a little more dark toward the corners.
 */
function shade(layer: HTMLCanvasElement, fit: { cx: number; lipLine: number }, mouth: { left: number; right: number; top: number; bottom: number }, seed: number): void {
  const n = FACE_SIZE
  const lc = layer.getContext('2d')!
  const blurred = document.createElement('canvas')
  blurred.width = n
  blurred.height = n
  const bc = blurred.getContext('2d')!
  bc.filter = 'blur(2.5px)'
  bc.drawImage(layer, 0, 0)
  const img = lc.getImageData(0, 0, n, n)
  const around = bc.getImageData(0, 0, n, n).data
  const d = img.data
  const h = mouth.bottom - mouth.top
  const halfW = (mouth.right - mouth.left) / 2
  const lipDepth = Math.max(6, h * 0.24)
  const rand = grainOf(seed)
  for (let y = 0; y < n; y++) {
    const underLip = y >= fit.lipLine - 2 ? 1 - LIP_SHADOW * (1 - smooth(fit.lipLine - 2, fit.lipLine + lipDepth, y)) : 1 - LIP_SHADOW
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4
      if (d[i + 3] === 0) continue
      // Occlusion: how much of the surroundings is not tooth (between the teeth, at the edges).
      const occ = 1 - OCCLUSION * (1 - around[i + 3] / 255)
      const corner = 1 - 0.3 * smooth(0.5, 1, Math.abs(x - fit.cx) / halfW)
      const k = occ * underLip * corner
      const g = (rand() - 0.5) * 5
      d[i] = Math.min(255, Math.max(0, d[i] * k + g))
      d[i + 1] = Math.min(255, Math.max(0, d[i + 1] * k + g))
      d[i + 2] = Math.min(255, Math.max(0, d[i + 2] * k + g))
    }
  }
  lc.putImageData(img, 0, 0)
}

let queue: Promise<unknown> = Promise.resolve()

/** The picture, as a PNG data URL. One at a time (one renderer). Rejects with SmileUnavailable when this computer cannot draw it. */
export function renderSmile(r: SmileRequest): Promise<string> {
  const run = queue.then(() => draw(r))
  queue = run.catch(() => undefined)
  return run
}

const seedOf = (s: string): number => {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

async function draw(r: SmileRequest): Promise<string> {
  const name = faceName(r.face)
  const [s, face] = await Promise.all([makeStage(), faceImage(name)])
  const m = faceDataOf(name).mouth
  const fit = fitOf(name, r.tune)
  // The frame: the lower face of this face (its mouth box), or the whole picture (the calibration screen only).
  const box = r.crop === null ? { x: 0, y: 0, w: FACE_SIZE, h: FACE_SIZE } : cropBox(m, r.crop ?? CROP, FACE_SIZE)
  const k = r.size / box.w
  const out = document.createElement('canvas')
  out.width = r.size
  out.height = Math.max(1, Math.round(box.h * k))
  const ctx = out.getContext('2d')
  if (!ctx) throw new SmileUnavailable('no 2D canvas')
  ctx.scale(k, k)
  ctx.translate(-box.x, -box.y)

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

  // 2. The teeth, oversampled, scaled down with a very light blur (the photo's softness).
  const teeth = renderTeeth(s, name, r.teeth, Math.round(FACE_SIZE * OVERSAMPLE), r.tune, r.display ?? SHADE_DISPLAY)
  const layer = document.createElement('canvas')
  layer.width = FACE_SIZE
  layer.height = FACE_SIZE
  const lc = layer.getContext('2d', { willReadFrequently: true })
  if (!lc) throw new SmileUnavailable('no 2D canvas')
  lc.imageSmoothingQuality = 'high'
  lc.filter = 'blur(0.35px)'
  lc.drawImage(teeth, 0, 0, FACE_SIZE, FACE_SIZE)
  lc.filter = 'none'

  // 3 and 4. The shadows on the teeth, and the grain.
  shade(layer, fit, m, seedOf(name + r.teeth.map(t => `${t.fdi}${t.shown ? t.shade : '-'}`).join('')))
  ctx.drawImage(layer, 0, 0)

  // 5. The face over everything: only the mouth opening shows what is behind.
  ctx.drawImage(face, 0, 0, FACE_SIZE, FACE_SIZE)

  // 6. The label, inside the picture.
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const fs = Math.max(10, Math.round(r.size * 0.026))
  ctx.font = `600 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`
  const tw = Math.min(ctx.measureText(r.stamp).width, r.size - 16)
  const pad = Math.round(fs * 0.45)
  const H = out.height
  ctx.fillStyle = 'rgba(255,255,255,0.82)'
  ctx.fillRect(r.size - tw - pad * 2 - 6, H - fs - pad * 2 - 6, tw + pad * 2, fs + pad * 2)
  ctx.fillStyle = '#1f2937'
  ctx.textBaseline = 'top'
  ctx.fillText(r.stamp, r.size - tw - pad - 6, H - fs - pad - 6, r.size - 16)

  return out.toDataURL('image/png')
}
