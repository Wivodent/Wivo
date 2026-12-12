/**
 * `import url from './face.webp?dataurl'`: the file as a data: URL, in the
 * bundle (Vite 5 has no `?inline` for pictures; it would emit a file and a
 * URL).
 *
 * Why (smile preview v1, TreatmentPlan/smile/smileRender.ts): the packaged
 * app runs from file://, and a picture loaded from a file:// URL taints the
 * canvas it is drawn on, so the finished smile illustration could not be
 * read back (toDataURL) for the option cards and the PDF. A data: URL never
 * taints. Each face is its own lazy chunk, loaded when it is first shown.
 *
 * Without this plugin (a preview page served over http) the same import is an
 * ordinary asset URL, which works there.
 */
import { readFile } from 'node:fs/promises'
import type { Plugin } from 'vite'

const SUFFIX = '?dataurl'
const TYPES: Record<string, string> = { webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }

export async function dataUrlModule(id: string): Promise<string | null> {
  if (!id.endsWith(SUFFIX)) return null
  const file = id.slice(0, -SUFFIX.length)
  const type = TYPES[file.split('.').pop()?.toLowerCase() ?? '']
  if (!type) throw new Error(`?dataurl: not a picture: ${file}`)
  const bytes = await readFile(file)
  return `export default ${JSON.stringify(`data:${type};base64,${bytes.toString('base64')}`)}\n`
}

export function dataUrlPlugin(): Plugin {
  return { name: 'wivo-dataurl', enforce: 'pre', load: id => dataUrlModule(id) }
}
