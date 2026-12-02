/** Settings -> Devices: an installation keeps its id across restarts, and another userData is another installation. */
import { describe, expect, it, beforeEach } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { installationId, forgetInstallationId } from './installationId'

const folder = () => mkdtempSync(join(tmpdir(), 'wivo-installation-'))

describe('installationId', () => {
  beforeEach(() => forgetInstallationId())

  it('made once, the same after a restart', () => {
    const dir = folder()
    const first = installationId(dir)
    expect(first).toMatch(/^[0-9a-f-]{36}$/)
    forgetInstallationId() // a restart: nothing in memory
    expect(installationId(dir)).toBe(first)
    expect(readFileSync(join(dir, 'installation-id'), 'utf8').trim()).toBe(first)
  })

  it('another userData folder is another installation', () => {
    const a = installationId(folder())
    forgetInstallationId()
    const b = installationId(folder())
    expect(a).not.toBe(b)
  })

  it('a damaged file is replaced by a new id', () => {
    const dir = folder()
    writeFileSync(join(dir, 'installation-id'), 'not an id', 'utf8')
    const id = installationId(dir)
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
