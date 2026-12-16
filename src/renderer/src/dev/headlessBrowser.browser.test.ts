/**
 * The browser tests' own browser (headlessBrowser.ts): it is gone after a test
 * that passed and after one that failed, with its profile. Skipped where no
 * browser is installed.
 */
import { describe, it, expect } from 'vitest'
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { launchBrowser, processesOn, type HeadlessBrowser } from './headlessBrowser'

const browser = [
  process.env.CHROME,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter((p): p is string => !!p).find(p => existsSync(p))

describe.skipIf(!browser)('the browser tests leave no browser running', () => {
  let passed: HeadlessBrowser | null = null
  let failed: HeadlessBrowser | null = null

  it('a test that closes it', async () => {
    passed = await launchBrowser(browser!, ['--disable-gpu'])
    expect(processesOn(passed.profile).length).toBeGreaterThan(0)
    await passed.close()
    expect(processesOn(passed.profile)).toEqual([])
    expect(existsSync(passed.profile)).toBe(false)
  }, 120_000)

  // A browser that is still starting spawns processes while it is being closed,
  // and under a full run's load that was one in the suite: close() had already
  // listed what to kill. Here it happens every time: a process on the profile
  // that is replaced by another the moment it is killed.
  it.runIf(process.platform === 'win32')('a process that starts while it is being closed is gone too', async () => {
    const b = await launchBrowser(browser!, ['--disable-gpu'])
    const dir = mkdtempSync(join(tmpdir(), 'wivo-late-process-'))
    const exe = join(dir, 'msedge-late.exe')
    copyFileSync(process.execPath, exe)
    // The one that starts them is plain node, so only its children count as being on the profile.
    const parent = spawn(process.execPath, ['-e', `
      const run = () => require('node:child_process').spawn(process.env.LATE_EXE, ['-e', 'setTimeout(() => {}, 90000)', process.env.LATE_TAG], { stdio: 'ignore' })
      const first = run()
      first.once('spawn', () => console.log(first.pid))
      first.once('exit', () => run().once('exit', () => process.exit()))
    `], { stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, LATE_EXE: exe, LATE_TAG: basename(b.profile) } })
    const ended = new Promise(r => parent.once('exit', r))
    try {
      const first = await new Promise<number>(r => parent.stdout.once('data', d => r(Number(String(d)))))
      expect(processesOn(b.profile)).toContain(first)
      await b.close()
      expect(processesOn(b.profile)).toEqual([])
      expect(existsSync(b.profile)).toBe(false)
    } finally {
      parent.kill()
      for (const pid of processesOn(b.profile)) { try { process.kill(pid) } catch { /* gone */ } }
      await ended
      rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
    }
  }, 120_000)

  // Fails on purpose, with the browser up and no close() of its own.
  it.fails('a test that fails with it open', async () => {
    failed = await launchBrowser(browser!, ['--disable-gpu'])
    throw new Error('on purpose')
  }, 120_000)

  it('after that failure it is gone too, on a profile of its own', () => {
    expect(failed).not.toBeNull()
    expect(failed!.profile).not.toBe(passed!.profile)
    expect(processesOn(failed!.profile)).toEqual([])
    expect(existsSync(failed!.profile)).toBe(false)
  }, 60_000)
})
