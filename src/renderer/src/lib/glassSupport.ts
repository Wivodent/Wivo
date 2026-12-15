/**
 * Glass theme (Overview v2): whether this computer can blur behind a surface
 * at a usable speed. With the GPU off (Electron's hardware acceleration
 * disabled, a remote desktop, a broken driver) Chromium still draws
 * backdrop-filter, in software: slow, and on some machines blank. Then
 * Glass light (<html data-glass="solid">, lib/glassLight): the stylesheet
 * makes the surfaces near-opaque and draws no blur (styles/index.css). A browser without
 * backdrop-filter at all is handled by the stylesheet's own @supports.
 *
 * The test is WebGL's renderer: none, or a software one (SwiftShader,
 * llvmpipe, Microsoft Basic Render Driver), means no GPU to blur with.
 */
import { setGpuOff } from './glassLight'

const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i

/** The renderer's name as WebGL reports it ('' without WebGL). */
function rendererName(doc: Document): string {
  try {
    const canvas = doc.createElement('canvas')
    const gl = (canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null
    if (!gl) return ''
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return name
  } catch {
    return ''
  }
}

/** True when a renderer name means the blur would be drawn without a GPU. */
export function isSoftwareRenderer(name: string): boolean {
  return name === '' || SOFTWARE.test(name)
}

/**
 * Once at start: no GPU means Glass light (lib/glassLight), whatever the
 * Reduce transparency switch says; otherwise the switch (and the guard) decide.
 */
export function markGlassSupport(doc: Document = document): void {
  setGpuOff(isSoftwareRenderer(rendererName(doc)))
}
