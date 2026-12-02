/**
 * The shared build `wivo` (scripts/shared-build.mjs, build-shared.mjs,
 * electron-builder.shared.cjs; docs/UPDATES-CHANNEL.md): no clinic inside,
 * updates from updates.wivodent.com, and nothing about Dentiks changes.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { SHARED_BUILD as RELEASE_SHARED_BUILD, SHARED_SOURCE as RELEASE_SHARED_SOURCE, SHARED_CHANNELS as RELEASE_CHANNELS } from '../shared/release/release'
import {
  BLANKED, SHARED_BUILD, SHARED_CHANNELS, SHARED_SOURCE, channelOption, envValues, sharedAppUpdateYmlProblem, sharedBuildEnv, sharedBundleProblems,
  sharedFeed, sharedInstallerName,
// @ts-expect-error plain .mjs without types
} from './shared-build.mjs'
// @ts-expect-error plain .mjs without types
import { isClinicId, parseClinic, PRODUCTION_REF, TEST_REF } from './clinic-config.mjs'
// @ts-expect-error plain .mjs without types
import { promotionProblem, releaseBranchProblem, compareXyz } from './release-lib.mjs'

const require = createRequire(import.meta.url)
const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const jwt = (role: string, ref = 'netnetnetnetnetnetne') => `eyJ${part({ alg: 'HS256' }).slice(3)}.${part({ role, ref })}.c2ln`
const NETWORK = 'https://netnetnetnetnetnetne.supabase.co'

describe('one definition of the shared build', () => {
  it('the tools and shared/release agree on the id, the address and the channels', () => {
    expect(SHARED_BUILD).toBe(RELEASE_SHARED_BUILD)
    expect(SHARED_SOURCE).toBe(RELEASE_SHARED_SOURCE)
    expect(SHARED_CHANNELS).toEqual([...RELEASE_CHANNELS])
    expect(sharedFeed('beta')).toBe('https://updates.wivodent.com/beta')
    expect(sharedInstallerName('2.5.0')).toBe('Wivo-Setup-2.5.0.exe')
  })

  it("electron-builder's config: dist-wivo, Wivo-Setup-<v>.exe, the shared channel's stable feed, no .env, main's identity", () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
    const c = require('./electron-builder.shared.cjs')
    expect(c.directories.output).toBe('dist-wivo')
    expect(c.artifactName).toBe('Wivo-Setup-${version}.${ext}')
    expect(c.publish).toEqual([{ provider: 'generic', url: sharedFeed('stable') }])
    expect(c.extraResources.some((r: { from: string }) => r.from === '.env')).toBe(false)
    expect([c.appId, c.productName]).toEqual([pkg.build.appId, pkg.build.productName])
    expect(sharedAppUpdateYmlProblem(`provider: generic\nurl: ${sharedFeed('stable')}\n`)).toBeNull()
    expect(sharedAppUpdateYmlProblem('provider: github\nowner: Wivodent\nrepo: Wivo\n')).toMatch(/GitHub/)
    expect(sharedAppUpdateYmlProblem('provider: generic\nurl: https://github.com/Wivodent/wivo-dentiks-releases/releases/download/stable\n')).toMatch(/not https:\/\/updates/)
    expect(pkg.scripts['dist:shared']).toBe('node scripts/build-shared.mjs')
  })

  it('--channel is stable or beta; the web app has no beta and there is no test channel here', () => {
    expect(channelOption('stable')).toBe('stable')
    expect(channelOption('beta')).toBe('beta')
    for (const bad of [undefined, '', 'true', 'test', 'Beta', 'nightly']) expect(() => channelOption(bad)).toThrow()
  })

  it('"wivo" is no clinic: clinics/wivo.json is refused', () => {
    expect(isClinicId('wivo')).toBe(false)
    expect(isClinicId('dentiks')).toBe(true)
    expect(parseClinic(JSON.stringify({ id: 'wivo' }), 'wivo').problems.join()).toMatch(/not "main" or "wivo"/)
  })
})

describe("the build's environment: no clinic in it (§3.2)", () => {
  it('the clinic values are set empty, so the root .env cannot supply them; the build id is wivo', () => {
    const { env, problems } = sharedBuildEnv({
      PATH: 'p', VITE_SUPABASE_URL: `https://${PRODUCTION_REF}.supabase.co`, MAIN_VITE_WIVO_BUILD: 'dentiks', GH_TOKEN: 'x', WIVO_R2_SECRET_ACCESS_KEY: 'y',
      WIVO_R2_ACCESS_KEY_ID: 'z',
    }, [`VITE_SUPABASE_URL=https://${TEST_REF}.supabase.co\nVITE_SUPABASE_ANON_KEY=${jwt('anon', TEST_REF)}`])
    expect(problems).toEqual([])
    for (const n of BLANKED) expect(env[n], n).toBe('')
    expect(env.MAIN_VITE_WIVO_BUILD).toBe('wivo')
    expect(env.PATH).toBe('p')
    expect(env.GH_TOKEN).toBeUndefined()
    expect(env.WIVO_R2_SECRET_ACCESS_KEY).toBeUndefined()
    expect(env.WIVO_R2_ACCESS_KEY_ID).toBeUndefined()
    expect(BLANKED).toEqual(expect.arrayContaining(['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'MAIN_VITE_WIVO_API', 'MAIN_VITE_WIVO_ORG', 'VITE_PHONE_URL', 'MAIN_VITE_WIVO_RELEASES_REPO']))
  })

  it("the Wivo Network's public address and key may stay (Wivo-wide), and only they", () => {
    const { allowed, problems } = sharedBuildEnv({}, [`# comment\nVITE_NETWORK_URL=${NETWORK}\nVITE_NETWORK_ANON_KEY="${jwt('anon')}"`])
    expect(problems).toEqual([])
    expect(allowed).toEqual({ refs: ['netnetnetnetnetnetne'], keys: [jwt('anon')] })
    expect(sharedBuildEnv({}, [`VITE_NETWORK_ANON_KEY=${jwt('service_role')}`]).problems.join()).toMatch(/not a public key/)
    expect(sharedBuildEnv({}, [`VITE_NETWORK_URL=https://${PRODUCTION_REF}.supabase.co`]).problems.join()).toMatch(/production/)
    expect(envValues('export A = "1"\n#B=2\r\nC=3').get('A')).toBe('1')
  })
})

describe("the scan of the shared build's bundle (§16)", () => {
  const allowed = { refs: ['netnetnetnetnetnetne'], keys: [jwt('anon')] }

  it('clean: no address but the Network\'s and the test copy\'s (lib/testCopy.ts names it to refuse it), no key but the Network\'s', () => {
    const bundle = `const n="${NETWORK}",k="${jwt('anon')}";const t="https://${TEST_REF}.supabase.co";const p="${PRODUCTION_REF}";`
    expect(sharedBundleProblems(bundle, allowed)).toEqual([])
  })

  it("a clinic's address, production's address, any other key or a secret: found", () => {
    expect(sharedBundleProblems('x="https://fwsrnsdrlrlmjfkkkhvp.supabase.co"', allowed)).toEqual(['a Supabase address (fwsrnsdrlrlmjfkkkhvp.supabase.co)'])
    expect(sharedBundleProblems(`x="https://${PRODUCTION_REF}.supabase.co"`, allowed).join()).toMatch(/production's/)
    expect(sharedBundleProblems(`k="${jwt('anon', 'fwsrnsdrlrlmjfkkkhvp')}"`, allowed).join()).toMatch(/a token \(role: anon\)/)
    expect(sharedBundleProblems('k="sb_publishable_ClinicKey_123456"', allowed).join()).toMatch(/a publishable key/)
    expect(sharedBundleProblems('k="sb_secret_abcdefghijkl"', allowed).join()).toMatch(/secret key/)
    expect(sharedBundleProblems(`x="${NETWORK}"`, { refs: [], keys: [] }).join()).toMatch(/netnetnetnetnetnetne/)
  })
})

describe('where the shared build is released from, and in which order (§5.3, §5.4)', () => {
  const base = { version: '2.5.0', clean: true, published: '2.4.9', publishedCommit: 'c'.repeat(40), containsPublished: true, compareVersions: compareXyz }

  it('main, or a hotfix branch; not testing. A clinic\'s releases stay on testing', () => {
    expect(releaseBranchProblem({ ...base, branch: 'main', home: 'main' })).toBeNull()
    expect(releaseBranchProblem({ ...base, branch: 'testing', home: 'main' })).toMatch(/built from main/)
    expect(releaseBranchProblem({ ...base, branch: 'hotfix-2.5.0', home: 'main' })).toBeNull()
    expect(releaseBranchProblem({ ...base, branch: 'testing' })).toBeNull()
    expect(releaseBranchProblem({ ...base, branch: 'main' })).toMatch(/built from testing/)
  })

  it('stable only after beta: signed onto beta here, and beta has this version or a later one', () => {
    const p = (o: object) => promotionProblem({ channel: 'stable', version: '2.5.0', signedOnBeta: true, betaPublished: '2.5.0', compareVersions: compareXyz, ...o })
    expect(p({})).toBeNull()
    expect(p({ betaPublished: '2.5.1' })).toBeNull()
    expect(p({ signedOnBeta: false })).toMatch(/never signed onto beta/)
    expect(p({ betaPublished: null })).toMatch(/nothing is published on beta/)
    expect(p({ betaPublished: '2.4.9' })).toMatch(/beta has 2\.4\.9/)
    expect(promotionProblem({ channel: 'beta', version: '2.5.0', signedOnBeta: false, betaPublished: null, compareVersions: compareXyz })).toBeNull()
  })
})
