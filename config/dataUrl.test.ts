import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { dataUrlModule } from './dataUrl'

describe('?dataurl (the smile faces, no tainted canvas in the packaged app)', () => {
  const face = join(__dirname, '..', 'src', 'renderer', 'src', 'assets', 'smile', 'faces', 'female-40-tone1.webp')
  it('a picture becomes a module whose default is its data: URL', async () => {
    const code = await dataUrlModule(`${face}?dataurl`)
    expect(code).toMatch(/^export default "data:image\/webp;base64,[A-Za-z0-9+/=]+"\n$/)
    expect(code).toContain(readFileSync(face).toString('base64').slice(0, 200))
  })
  it('anything else is left to Vite', async () => {
    expect(await dataUrlModule(face)).toBeNull()
    await expect(dataUrlModule(`${face}.txt?dataurl`)).rejects.toThrow(/not a picture/)
  })
  it('the desktop build uses it, and the faces are asked for that way', () => {
    expect(readFileSync(join(__dirname, '..', 'electron.vite.config.ts'), 'utf8')).toContain('dataUrlPlugin()')
    expect(readFileSync(join(__dirname, '..', 'src', 'renderer', 'src', 'components', 'TreatmentPlan', 'smile', 'smileRender.ts'), 'utf8'))
      .toContain("query: '?dataurl'")
  })
})
