#!/usr/bin/env node
/**
 * The shared Windows installer, build `wivo` (docs/UPDATES-CHANNEL.md,
 * docs/PLAN-SELF-SERVE-ONBOARDING.md §3.2). Run on Kevin's machine, never in CI:
 *
 *   npm run dist:shared
 *
 * (npm run release -- --channel beta runs it, and then makes the release.)
 *
 * What it does, in order, and stops at the first refusal:
 *   1. branch is `main`, or a hotfix branch hotfix-X.Y.Z that passes
 *      release-lib's releaseBranchProblem against the newest shared release
 *      this machine built (releases/wivo/); working tree clean;
 *   2. the build's environment (scripts/shared-build.mjs sharedBuildEnv): NO
 *      clinic address, key, organisation, phone address, push key or error
 *      reporting (each set empty, so the root .env cannot supply one), build
 *      id `wivo`, no token from the environment passed on;
 *   3. builds;
 *   4. scans the built app (out/): no `*.supabase.co` address and no key but
 *      the Wivo Network's public ones, no secret (sharedBundleProblems);
 *   5. packages with scripts/electron-builder.shared.cjs: no `.env` resource,
 *      output in dist-wivo/, updates from updates.wivodent.com, nothing
 *      published;
 *   6. checks the package the same way and prints the installer's SHA-256.
 *
 * It sends nothing anywhere and reads no secret.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compareXyz, latestLocalRelease, releaseBranchProblem } from './release-lib.mjs'
import {
  SHARED_BUILD, SHARED_OUT, sharedAppUpdateYmlProblem, sharedBuildEnv, sharedBundleProblems, sharedInstallerName,
} from './shared-build.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const fail = (msg) => { console.error(`\nRefused: ${msg}\n`); process.exit(1) }
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
const run = (script, args, env) => execFileSync(process.execPath, [join(ROOT, script), ...args], { cwd: ROOT, env, stdio: 'inherit' })

function* filesIn(dir, maxBytes) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) yield* filesIn(p, maxBytes)
    else if (st.size <= maxBytes) yield [p, readFileSync(p, 'latin1')]
  }
}

function scan(dir, allowed) {
  const bad = []
  let n = 0
  for (const [p, text] of filesIn(dir, 50_000_000)) {
    n++
    for (const what of sharedBundleProblems(text, allowed)) bad.push(`${p}: ${what}`)
  }
  if (bad.length) fail(`the shared build holds what it may not:\n  ${bad.join('\n  ')}`)
  console.log(`  scanned ${n} files in ${dir}: no clinic address, no key, no secret`)
}

function findEnvFiles(dir) {
  const hits = []
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) hits.push(...findEnvFiles(p))
    else if (name === '.env' || name.startsWith('.env.')) hits.push(p)
  }
  return hits
}

// 1. a known commit, from main or a hotfix branch
const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
if (git('status', '--porcelain') !== '') fail('the working tree has changes; commit or stash them first, so the installer is a known commit')
const version = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version
if (branch !== 'main') {
  const last = latestLocalRelease(join(ROOT, 'releases', SHARED_BUILD), { below: version })
  let containsPublished = false
  if (last?.commit) {
    try { execFileSync('git', ['merge-base', '--is-ancestor', last.commit, 'HEAD'], { cwd: ROOT }); containsPublished = true } catch { /* not an ancestor */ }
  }
  const why = releaseBranchProblem({
    branch, version, clean: true, published: last?.version ?? null, publishedCommit: last?.commit ?? null,
    containsPublished, compareVersions: compareXyz, home: 'main',
  })
  if (why) fail(why)
}
const commit = git('rev-parse', '--short', 'HEAD')

// 2. the environment: no clinic in it
const envFiles = ['.env', '.env.local', '.env.production', '.env.production.local']
  .map(n => join(ROOT, n)).filter(p => existsSync(p)).map(p => readFileSync(p, 'utf8'))
const { env, allowed, problems } = sharedBuildEnv(process.env, envFiles)
if (problems.length) fail(problems.join('\n  '))
console.log(`Wivo (shared build ${SHARED_BUILD}) ${version} · commit ${commit} · no clinic inside`)

// 3. the build
console.log('\nBuilding the app…')
run('node_modules/electron-vite/bin/electron-vite.js', ['build'], env)

// 4. scan the build
console.log('\nChecking the build…')
scan(join(ROOT, 'out'), allowed)

// 5. package
rmSync(join(ROOT, SHARED_OUT), { recursive: true, force: true })
console.log('\nPackaging…')
run('node_modules/electron-builder/cli.js',
  ['--win', '--x64', '--publish', 'never', '--config', 'scripts/electron-builder.shared.cjs', '--config.forceCodeSigning=false'], env)

// 6. check the package
console.log('\nChecking the package…')
const unpacked = join(ROOT, SHARED_OUT, 'win-unpacked')
if (!existsSync(unpacked)) fail(`${SHARED_OUT}/win-unpacked is missing, so the package cannot be checked`)
const found = findEnvFiles(unpacked)
if (found.length) fail(`the package holds an env file:\n  ${found.join('\n  ')}`)
console.log('  no .env in the package')
const feedFile = join(unpacked, 'resources', 'app-update.yml')
const feedProblem = sharedAppUpdateYmlProblem(existsSync(feedFile) ? readFileSync(feedFile, 'utf8') : '')
if (feedProblem) fail(`resources/app-update.yml: ${feedProblem}`)
console.log('  updates from updates.wivodent.com only (app-update.yml)')
scan(join(unpacked, 'resources'), allowed)

const exe = sharedInstallerName(version)
if (!existsSync(join(ROOT, SHARED_OUT, exe))) fail(`${SHARED_OUT}/${exe} is missing after packaging`)
const sha = createHash('sha256').update(readFileSync(join(ROOT, SHARED_OUT, exe))).digest('hex')
console.log(`\nDone.\n  Installer: ${SHARED_OUT}/${exe}\n  Commit:    ${commit}\n  SHA-256:   ${sha}\n`)
console.log('It connects to no clinic until a licence is opened on it ("Connect Wivo to your clinic"). Windows will warn that the file is unsigned: that is expected.')
