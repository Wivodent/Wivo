/**
 * This installation's id, for Settings -> Devices (sql/169): a random UUID
 * made once and kept in userData, so it stays the same across restarts and
 * updates and is different on every computer (and in every userData folder:
 * test mode and each test profile are installations of their own). It is not
 * in the licence and not in the page's storage. It says nothing about the
 * computer or the person: no host name, no user, no hardware id.
 */
import { randomUUID } from 'crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

const FILE = 'installation-id'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

let cached: { dir: string; id: string } | null = null

/** The id kept in `dir`; made and written there the first time. Null only when the folder cannot be written. */
export function installationId(dir: string): string | null {
  if (cached?.dir === dir) return cached.id
  let id: string | null = null
  try {
    const kept = readFileSync(join(dir, FILE), 'utf8').trim().toLowerCase()
    if (UUID.test(kept)) id = kept
  } catch { /* first start */ }
  if (!id) {
    id = randomUUID()
    try {
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, FILE), id + '\n', 'utf8')
    } catch {
      // A read-only folder: report nothing rather than a new device on every start.
      return null
    }
  }
  cached = { dir, id }
  return id
}

/** For the tests: forget the cached id. */
export function forgetInstallationId(): void { cached = null }
