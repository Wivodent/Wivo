/**
 * A QR code, drawn as one SVG path from the encoder's module grid
 * (qrcode-generator): no markup from the library goes into the page.
 * Black on white with the standard 4-module quiet zone, in every theme, so
 * any camera reads it.
 */
import qrcode from 'qrcode-generator'

/** The dark modules, row by row. */
export function qrModules(text: string): boolean[][] {
  const q = qrcode(0, 'M')
  q.addData(text)
  q.make()
  const n = q.getModuleCount()
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)))
}

/** The path of the dark modules, offset by the quiet zone. */
export function qrPath(modules: readonly (readonly boolean[])[], quiet = 4): string {
  const parts: string[] = []
  modules.forEach((row, r) => row.forEach((dark, c) => { if (dark) parts.push(`M${c + quiet} ${r + quiet}h1v1h-1z`) }))
  return parts.join('')
}

export function QrCode({ text, size = 240, label }: { text: string; size?: number; label: string }) {
  const modules = qrModules(text)
  const box = modules.length + 8
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${box} ${box}`} shapeRendering="crispEdges" data-qr>
      <rect width={box} height={box} fill="#ffffff" />
      <path d={qrPath(modules)} fill="#000000" />
    </svg>
  )
}
