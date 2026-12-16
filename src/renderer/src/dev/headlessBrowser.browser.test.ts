/**
 * The browser tests' own browser (headlessBrowser.ts): it is gone after a test
 * that passed and after one that failed, with its profile. Skipped where no
 * browser is installed.
 */
import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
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
