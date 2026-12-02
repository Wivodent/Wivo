/**
 * The build carries no clinic's address (RIGA-GO-LIVE.md B2,
 * docs/PLAN-SELF-SERVE-ONBOARDING.md §3.2): the app takes its connection from
 * the signed licence at run time (lib/supabase.ts, lib/testCopy
 * supabaseTarget, main/license.ts licensedBoot).
 *
 * A clinic's own installer (scripts/build-clinic.mjs, Dentiks's until it has
 * moved, §5.6) still builds its address in on Kevin's machine; that path has
 * its own checks in scripts/clinicBuild.test.ts. Nothing here touches it.
 */
import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

describe("main's CI (.github/workflows/build.yml)", () => {
  const yml = readFileSync('.github/workflows/build.yml', 'utf8')

  it('writes no VITE_SUPABASE_* value, from secrets or otherwise (B2)', () => {
    for (const line of yml.split('\n')) {
      if (line.trim().startsWith('#')) continue
      expect(line, line).not.toMatch(/VITE_SUPABASE_/)
    }
  })

  it('writes no .env file at all', () => {
    expect(yml).not.toMatch(/>\s*\.env\b/)
  })
})

describe('where the app reads a Supabase address from the build', () => {
  /** Every .ts/.tsx file under `dir`, tests excluded. */
  const files = (dir: string): string[] => readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return files(p)
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p.replace(/\\/g, '/')] : []
  })

  it('only lib/supabase.ts (through supabaseTarget) and the phone entry (to know whether it has one)', () => {
    const readers = [...files('src'), ...files('shared')]
      .filter(f => /import\.meta\.env\.VITE_SUPABASE_/.test(readFileSync(f, 'utf8')))
      .sort()
    expect(readers).toEqual(['src/renderer/src/lib/supabase.ts', 'src/renderer/src/mobile/main.tsx'])
  })

  it('the client is built from supabaseTarget, which is given the licence', () => {
    const src = readFileSync('src/renderer/src/lib/supabase.ts', 'utf8')
    expect(src).toMatch(/supabaseTarget\(\s*import\.meta\.env\.MODE,[\s\S]*?boot\.api,\s*boot\.conn,\s*\)/)
    expect(src).toMatch(/createClient\(supabaseUrl, supabaseAnonKey/)
  })
})
