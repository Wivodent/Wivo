/**
 * The tooth model (resources/teeth.glb), parsed once per session and shared by
 * the 3D chart (Odontogram3D) and the smile illustration (TreatmentPlan/smile).
 * Each CLONES it (geometry and textures shared, materials their own).
 */
import type * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

let cached: Promise<THREE.Group | null> | null = null

/**
 * Parses the model once per session.
 *
 * Resolves to null for every failure — missing file, missing bridge, corrupt
 * bytes — because the caller's answer is the same in all of them: show the 2D
 * chart. A rejected promise would also poison the cache for the rest of the
 * session.
 */
export function sharedModel(): Promise<THREE.Group | null> {
  cached ??= (async () => {
    const bytes = await window.wivo?.getTeethModel?.()
    if (!bytes) return null
    const gltf = await new GLTFLoader().parseAsync(bytes, '')
    return gltf.scene
  })().catch(() => null)
  return cached
}
