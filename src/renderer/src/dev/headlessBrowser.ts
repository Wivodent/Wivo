/**
 * The headless Edge or Chrome of the browser tests (*.browser.test.ts).
 *
 * Every launch has a profile of its own, made for it and deleted after it (a
 * kept one served stale prebundled modules from its cache), and its own free
 * debugging port, so it can never attach to a browser left from another run.
 *
 * It is closed when the test is over, however it ended: the test's own
 * `finally` calls `close()`, and `onTestFinished` calls it too, which also
 * covers a failure before the `try` and a timeout. Closing asks the browser
 * to close itself, because killing the process we started does not: Edge
 * hands over to another process. Whatever still runs on this profile after
 * that is killed by the profile's name, and nothing else is touched.
 */
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { onTestFinished } from 'vitest'

export interface HeadlessBrowser {
  /** The DevTools port: `http://127.0.0.1:${port}/json`. */
  port: number
  /** Its profile folder, gone after close(). */
  profile: string
  close(): Promise<void>
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

function powershell(script: string): string {
  return spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf-8', windowsHide: true }).stdout ?? ''
}

const onProfile = (profile: string) =>
  `Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.Name -match '^(msedge|chrome)' -and $_.CommandLine -like '*${basename(profile)}*' }`

/** The ids of the browser processes running on this profile. */
export function processesOn(profile: string): number[] {
  const out = process.platform === 'win32'
    ? powershell(`${onProfile(profile)} | ForEach-Object { $_.ProcessId }`)
    : spawnSync('pgrep', ['-f', basename(profile)], { encoding: 'utf-8' }).stdout ?? ''
  return out.split(/\s+/).filter(Boolean).map(Number)
}

function killProcessesOn(profile: string): void {
  if (process.platform === 'win32') powershell(`${onProfile(profile)} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`)
  else spawnSync('pkill', ['-9', '-f', basename(profile)])
}

async function removed(profile: string, tries: number): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    try { rmSync(profile, { recursive: true, force: true }); return true } catch { await wait(250) }
  }
  return false
}

/** Starts the browser at `exe` headless, on a fresh profile. Call it inside the test. */
export async function launchBrowser(exe: string, args: readonly string[] = []): Promise<HeadlessBrowser> {
  const profile = mkdtempSync(join(tmpdir(), 'wivo-browser-test-'))
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, ...args, 'about:blank'], { stdio: 'ignore' })
  proc.on('error', () => { /* said below: it never opened its port */ })

  let port = 0
  let path = ''
  // The worker going away mid-test (Ctrl+C): the last chance, so synchronous.
  const onExit = () => killProcessesOn(profile)
  process.once('exit', onExit)

  const shutDown = async (): Promise<void> => {
    let closed = false
    if (port) {
      closed = await new Promise<boolean>(done => {
        const timer = setTimeout(() => done(false), 5000)
        const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`)
        ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }))
        ws.onclose = () => { clearTimeout(timer); done(true) }
        ws.onerror = () => { clearTimeout(timer); done(false) }
      })
    }
    proc.kill()
    if (!closed || process.platform !== 'win32') killProcessesOn(profile)
    // On Windows the folder stays locked while a process still uses it.
    if (!await removed(profile, 20)) {
      killProcessesOn(profile)
      await removed(profile, 20)
    }
    process.removeListener('exit', onExit)
  }
  let closing: Promise<void> | null = null
  const close = (): Promise<void> => (closing ??= shutDown())
  onTestFinished(close, 30_000)

  // With port 0 the browser picks one and writes it, and its own socket's path, into the profile.
  const portFile = join(profile, 'DevToolsActivePort')
  for (let i = 0; i < 200 && !port; i++) {
    if (existsSync(portFile)) {
      try {
        const [p, s] = readFileSync(portFile, 'utf-8').split(/\r?\n/)
        if (Number(p) > 0 && s) { path = s; port = Number(p); break }
      } catch { /* being written */ }
    }
    await wait(150)
  }
  if (!port) {
    await close()
    throw new Error(`the headless browser did not start: ${exe}`)
  }
  return { port, profile, close }
}
