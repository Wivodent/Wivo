/**
 * The phone app's rules (part 1 of the new look): what the menu offers, whose
 * jobs and steps Today and My jobs count, what the job's sticky button says,
 * and the few seconds of Undo after it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { decidePermission, menuAllows, type PermissionKey, type Who } from '@shared/permissions'
import { nodeStates, type FlowNode } from '@shared/workflow/flow'
import type { JobStage } from '../lib/jobStages'
import type { FreeStep } from '../lib/freeSteps'
import type { Job } from '../types/job'

vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { phoneMay, phoneMenuItems } = await import('./menu')
const { myOpenSteps, myJobGroups, scopedJobs, dueCounts, countsWholeClinic, stepWork } = await import('./mySteps')
const { jobButton, buttonCount } = await import('./jobButton')
const { createUndoWindow, UNDO_MS } = await import('./undoWindow')
const { withRecent } = await import('./recentJobs')

// ── The menu ────────────────────────────────────────────────────────────────

const menuFor = (o: { role: Who['role']; admin?: boolean; grants?: PermissionKey[]; modules?: string[]; canWrite?: boolean }) => {
  const moduleOn = (m: string) => (o.modules ?? ['jobs', 'portal']).includes(m)
  const who: Who = {
    role: o.role, isOrgAdmin: !!o.admin, licenceCanWrite: o.canWrite ?? true, moduleOn,
    granted: p => (o.grants ?? []).includes(p),
  }
  const may = phoneMay({ sees: place => menuAllows(place, who), can: p => decidePermission(p, who), moduleOn })
  return { items: phoneMenuItems(may), newJob: may.newJob }
}

describe('the menu follows the person\'s permissions', () => {
  it('the owner: everything, and New job', () => {
    expect(menuFor({ role: 'owner' })).toEqual({ items: ['home', 'my', 'free', 'jobs', 'orders'], newJob: true })
  })

  it('a technician without Network orders: no Orders', () => {
    expect(menuFor({ role: 'worker', grants: ['jobs.write'] })).toEqual({ items: ['home', 'my', 'free', 'jobs'], newJob: true })
  })

  it('granted Network orders: Orders', () => {
    expect(menuFor({ role: 'worker', grants: ['network.orders'] }).items).toContain('orders')
  })

  it('an admin has Network orders without a grant', () => {
    expect(menuFor({ role: 'worker', admin: true }).items).toContain('orders')
  })

  it('without the licence\'s Network module: no Orders, not even for the owner', () => {
    expect(menuFor({ role: 'owner', modules: ['jobs'] }).items).not.toContain('orders')
  })

  it('without Edit jobs, or on an expired licence: no New job', () => {
    expect(menuFor({ role: 'worker' }).newJob).toBe(false)
    expect(menuFor({ role: 'owner', canWrite: false }).newJob).toBe(false)
  })

  it('a patient account: nothing', () => {
    expect(menuFor({ role: 'patient' })).toEqual({ items: [], newJob: false })
  })

  it('no Messages and no My pay yet', () => {
    const items = menuFor({ role: 'owner' }).items as string[]
    expect(items).not.toContain('messages')
    expect(items).not.toContain('pay')
  })
})

// ── Today and My jobs ───────────────────────────────────────────────────────

const ME = 'mari'
const NOW = new Date(2030, 0, 8, 12, 0)
const at = (day: number, hour: number) => new Date(2030, 0, day, hour, 0).toISOString()
const job = (id: string, o: Partial<Job> = {}): Job => ({
  id, job_code: id.toUpperCase(), status: 'print', patsient: `Patient ${id}`, too: 'Kroon', hambad: '21',
  valmis_aeg: at(10, 16), updated_at: at(8, 9), assigned_to: null, designed_by: null, revisions: [],
  work_items: [{ id: `${id}-a`, too: 'Kroon', hambad: '21' }], ...o,
} as unknown as Job)
const stage = (id: string, key: string, position: number, people: string[], o: Partial<JobStage> & { items?: string[] } = {}): JobStage => {
  const { items, ...rest } = o
  return {
    id, stageKey: key, position, task: null, skipped: false, startedAt: null, startedBy: null, doneAt: null, doneBy: null,
    people, itemIds: items ?? null, ...rest,
  }
}

describe('your steps today', () => {
  const a = job('a'), b = job('b', { valmis_aeg: at(9, 16) })
  const stages = new Map([
    ['a', [
      stage('a1', 'disain', 0, [ME], { items: ['a-a'], doneAt: at(7, 10), doneBy: ME }),
      stage('a2', 'print', 1, [ME], { items: ['a-a'], startedAt: at(8, 9), startedBy: ME }),
      stage('a3', 'poleeri', 2, [ME], { items: ['a-a'] }),
    ]],
    ['b', [
      stage('b1', 'disain', 0, [ME], { items: ['b-a'] }),
      stage('b2', 'print', 1, ['jaan'], { items: ['b-a'] }),
    ]],
  ])

  it('mine only: in progress, then ready to start, then next', () => {
    expect(myOpenSteps([a, b], stages, ME, 'valmis').map(s => [s.id, s.state]))
      .toEqual([['a2', 'progress'], ['b1', 'ready'], ['a3', 'next']])
    expect(myOpenSteps([a, b], stages, 'jaan', 'valmis').map(s => [s.id, s.state])).toEqual([['b2', 'next']])
  })

  it('nothing of a finished job, and nothing for nobody', () => {
    expect(myOpenSteps([job('a', { status: 'valmis' })], stages, ME, 'valmis')).toEqual([])
    expect(myOpenSteps([a, b], stages, '', 'valmis')).toEqual([])
  })

  it('a job made before the flow runs by its status', () => {
    const old = job('o', { status: 'print', work_items: [] })
    const rows = new Map([['o', [stage('o1', 'disain', 0, [ME]), stage('o2', 'print', 1, [ME]), stage('o3', 'poleeri', 2, [ME])]]])
    expect(myOpenSteps([old], rows, ME, 'valmis').map(s => [s.id, s.state])).toEqual([['o2', 'ready'], ['o3', 'next']])
  })

  it('names the step\'s work and teeth from the items it covers', () => {
    const two = job('t', { work_items: [{ id: 'x', too: 'Kroon', hambad: '21' }, { id: 'y', too: 'Implantkroon', hambad: '36' }] as never })
    expect(stepWork(two, ['y'])).toEqual({ work: 'Implantkroon', teeth: ['36'] })
    expect(stepWork(two, ['x', 'y'])).toEqual({ work: 'Kroon + Implantkroon', teeth: ['21', '36'] })
    expect(stepWork(job('n', { work_items: [], too: 'Sild', hambad: '24, 25' }), [])).toEqual({ work: 'Sild', teeth: ['24', '25'] })
  })
})

describe('My jobs: Now, Next, Done today', () => {
  const jobs = [job('now'), job('next'), job('did'), job('old'), job('finished', { status: 'valmis' }), job('theirs')]
  const item = (j: string) => [`${j}-a`]
  const stages = new Map([
    ['now', [stage('n1', 'print', 0, [ME], { items: item('now') }), stage('n2', 'poleeri', 1, [ME], { items: item('now') })]],
    ['next', [stage('x1', 'print', 0, ['jaan'], { items: item('next') }), stage('x2', 'poleeri', 1, [ME], { items: item('next') })]],
    ['did', [stage('d1', 'print', 0, [ME], { items: item('did'), doneAt: at(8, 10), doneBy: ME }), stage('d2', 'poleeri', 1, ['jaan'], { items: item('did') })]],
    ['old', [stage('o1', 'print', 0, [ME], { items: item('old'), doneAt: at(6, 10), doneBy: ME }), stage('o2', 'poleeri', 1, ['jaan'], { items: item('old') })]],
    ['finished', [stage('f1', 'valmis', 0, [ME], { items: item('finished'), doneAt: at(8, 11), doneBy: ME })]],
    ['theirs', [stage('t1', 'print', 0, ['jaan'], { items: item('theirs') })]],
  ])
  const ids = (g: ReturnType<typeof myJobGroups>) => ({ now: g.now.map(r => r.job.id), next: g.next.map(r => r.job.id), doneToday: g.doneToday.map(r => r.job.id).sort() })

  it('each job once, in the first group that fits', () => {
    expect(ids(myJobGroups(jobs, stages, ME, NOW, 'valmis'))).toEqual({ now: ['now'], next: ['next'], doneToday: ['did', 'finished'] })
  })

  it('another person gets their own', () => {
    expect(ids(myJobGroups(jobs, stages, 'jaan', NOW, 'valmis'))).toEqual({ now: ['next', 'did', 'old', 'theirs'], next: [], doneToday: [] })
  })

  it('yesterday\'s work is not Done today', () => {
    expect(myJobGroups(jobs, stages, ME, new Date(2030, 0, 9, 12), 'valmis').doneToday).toEqual([])
  })
})

describe('Due today and Overdue', () => {
  const mineDue = job('m1', { assigned_to: ME, valmis_aeg: at(8, 16) })
  const mineLate = job('m2', { designed_by: ME, valmis_aeg: at(6, 16) })
  const stepLate = job('m3', { valmis_aeg: at(7, 16) })
  const theirsDue = job('t1', { assigned_to: 'jaan', valmis_aeg: at(8, 17) })
  const theirsLate = job('t2', { assigned_to: 'jaan', valmis_aeg: at(5, 16) })
  const done = job('d', { assigned_to: ME, status: 'valmis', valmis_aeg: at(5, 16) })
  const all = [mineDue, mineLate, stepLate, theirsDue, theirsLate, done]
  const stages = new Map([['m3', [stage('s1', 'print', 0, [ME])]]])

  it('a technician: their own jobs, those they have a step on included', () => {
    expect(countsWholeClinic({ isOwner: false, isOrgAdmin: false })).toBe(false)
    const c = dueCounts(scopedJobs(all, { all: false, me: ME, stages }), NOW, 'valmis')
    expect(c).toEqual({ dueToday: 1, overdue: 2, dueTodayIds: ['m1'], overdueIds: ['m2', 'm3'] })
  })

  it('an owner or an admin: the whole clinic', () => {
    expect(countsWholeClinic({ isOwner: true, isOrgAdmin: false })).toBe(true)
    expect(countsWholeClinic({ isOwner: false, isOrgAdmin: true })).toBe(true)
    const c = dueCounts(scopedJobs(all, { all: true, me: ME, stages }), NOW, 'valmis')
    expect(c).toMatchObject({ dueToday: 2, overdue: 3, overdueIds: ['t2', 'm2', 'm3'] })
  })

  it('due earlier today is both, as on the desktop\'s Overview', () => {
    const c = dueCounts([job('e', { valmis_aeg: at(8, 9) })], NOW, 'valmis')
    expect(c).toMatchObject({ dueToday: 1, overdue: 1 })
  })

  it('somebody with nothing of their own: zeros', () => {
    expect(dueCounts(scopedJobs(all, { all: false, me: 'liis', stages }), NOW, 'valmis')).toMatchObject({ dueToday: 0, overdue: 0 })
  })
})

// ── The job's sticky button ─────────────────────────────────────────────────

const node = (id: string, key: string, position: number, items: string[], people: string[], o: Partial<FlowNode> = {}): FlowNode => ({
  id, rowId: id, stageKey: key, position, itemIds: items, people, skipped: false, doneAt: null, startedAt: null, ...o,
})
const free = (id: string, key: string, items: string[], o: Partial<FreeStep> = {}): FreeStep => ({
  stageId: id, jobId: 'j', jobCode: 'J', stageKey: key, position: 1, itemIds: items, teeth: 1, ready: true, myPay: 12.5, requestedBy: null, toAnswer: false, ...o,
})
const button = (nodes: FlowNode[], o: Partial<Parameters<typeof jobButton>[0]> = {}) => jobButton({
  nodes, states: nodeStates(nodes), me: ME, flow: true, status: 'print', mayEditJobs: true, free: [], doneStageKey: 'valmis', ...o,
})

describe('the job\'s button', () => {
  const design = node('d', 'disain', 0, ['a'], [ME], { doneAt: at(7, 10) })

  it('start: my step is now and not started', () => {
    const b = button([design, node('p', 'print', 1, ['a'], [ME]), node('q', 'poleeri', 2, ['a'], [ME])])
    expect(b).toMatchObject({ kind: 'start', stageKey: 'print' })
    expect(buttonCount(b!)).toBe(1)
  })

  it('done: my step is now and started', () => {
    expect(button([design, node('p', 'print', 1, ['a'], [ME], { startedAt: at(8, 9) })])).toMatchObject({ kind: 'done', stageKey: 'print' })
  })

  it('a Start waiting out its Undo counts as started', () => {
    expect(button([design, node('p', 'print', 1, ['a'], [ME])], { starting: new Set(['p']) })).toMatchObject({ kind: 'done' })
  })

  it('nothing while my step waits for someone else\'s', () => {
    expect(button([node('d', 'disain', 0, ['a'], ['jaan']), node('p', 'print', 1, ['a'], [ME])])).toBeNull()
  })

  it('nothing for somebody else\'s step, the owner too: that is done from the step itself', () => {
    expect(button([node('p', 'print', 0, ['a'], ['jaan'], { startedAt: at(8, 9) })])).toBeNull()
  })

  it('a job with nobody on any step is worked by whoever may edit jobs', () => {
    expect(button([node('p', 'print', 0, ['a'], [])])).toMatchObject({ kind: 'start' })
    expect(button([node('p', 'print', 0, ['a'], [])], { mayEditJobs: false })).toBeNull()
  })

  it('a job made before the flow: only the step it is at', () => {
    const nodes = [node('p', 'print', 0, ['a'], [ME]), node('q', 'poleeri', 1, ['b'], [ME])]
    expect(button(nodes, { flow: false, status: 'poleeri' })).toMatchObject({ kind: 'start', stageKey: 'poleeri' })
  })

  describe('two items', () => {
    const two = [node('p1', 'print', 0, ['a'], [ME]), node('p2', 'print', 1, ['b'], [ME])]

    it('both at Printing: one button for two', () => {
      const b = button(two)!
      expect(b).toMatchObject({ kind: 'start', stageKey: 'print' })
      expect(buttonCount(b)).toBe(2)
    })

    it('both started: Mark done (2)', () => {
      const b = button(two.map(n => ({ ...n, startedAt: at(8, 9) })))!
      expect(b.kind).toBe('done')
      expect(buttonCount(b)).toBe(2)
    })

    it('one started: Mark done for that one', () => {
      expect(button([{ ...two[0] }, { ...two[1], startedAt: at(8, 9) }])).toMatchObject({ kind: 'done', nodes: [{ id: 'p2' }] })
    })

    it('the switch on one item: that item\'s step only', () => {
      expect(button(two, { itemId: 'b' })).toMatchObject({ kind: 'start', nodes: [{ id: 'p2' }] })
    })

    it('different steps now: the earlier one', () => {
      const b = button([node('p', 'print', 0, ['a'], [ME]), node('q', 'poleeri', 1, ['b'], [ME])])!
      expect(b).toMatchObject({ kind: 'start', stageKey: 'print' })
      expect(buttonCount(b)).toBe(1)
    })
  })

  describe('take', () => {
    const open = [node('d', 'disain', 0, ['a'], ['jaan'], { doneAt: at(7, 10) }), node('p', 'print', 1, ['a'], [])]

    it('a free step: Take this step', () => {
      expect(button(open, { free: [free('p', 'print', ['a'])] })).toMatchObject({ kind: 'take', steps: [{ stageId: 'p' }] })
    })

    it('my own step comes first', () => {
      expect(button([...open, node('m', 'poleeri', 2, ['b'], [ME])], { free: [free('p', 'print', ['a'])] })).toMatchObject({ kind: 'start', stageKey: 'poleeri' })
    })

    it('ready ones before later ones; later ones when nothing is ready', () => {
      const later = free('q', 'poleeri', ['a'], { ready: false, position: 2 })
      expect(button(open, { free: [later, free('p', 'print', ['a'])] })).toMatchObject({ steps: [{ stageId: 'p' }] })
      expect(button(open, { free: [later] })).toMatchObject({ kind: 'take', steps: [{ stageId: 'q' }] })
    })

    it('two free at once: a choice of two', () => {
      const b = button(open, { free: [free('p', 'print', ['a']), free('p2', 'print', ['b'])] })!
      expect(buttonCount(b)).toBe(2)
    })

    it('not one already asked for, nor a request to answer, nor the last step', () => {
      expect(button(open, { free: [free('p', 'print', ['a'], { requestedBy: ME })] })).toBeNull()
      expect(button(open, { free: [free('p', 'print', ['a'], { toAnswer: true, requestedBy: 'jaan' })] })).toBeNull()
      expect(button(open, { free: [free('p', 'valmis', ['a'])] })).toBeNull()
    })

    it('a free step on a job with nobody on it is taken, not started', () => {
      expect(button([node('p', 'print', 0, ['a'], [])], { free: [free('p', 'print', ['a'])] })).toMatchObject({ kind: 'take' })
    })

    it('the switch on another item: not offered', () => {
      expect(button(open, { free: [free('p', 'print', ['a'])], itemId: 'b' })).toBeNull()
    })
  })
})

// ── Undo ────────────────────────────────────────────────────────────────────

describe('undo', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  const make = () => {
    const seen: (string | null)[] = []
    const errors: unknown[] = []
    return { seen, errors, w: createUndoWindow({ onChange: o => seen.push(o?.label ?? null), onError: e => errors.push(e) }) }
  }

  it('a Start is not sent before the window closes', async () => {
    const { w } = make()
    const commit = vi.fn(async () => {})
    w.offer({ label: 'Printing started', commit, starting: ['p'] })
    await vi.advanceTimersByTimeAsync(UNDO_MS - 1)
    expect(commit).not.toHaveBeenCalled()
    expect(w.current()?.starting).toEqual(['p'])
    await vi.advanceTimersByTimeAsync(1)
    expect(commit).toHaveBeenCalledTimes(1)
    expect(w.current()).toBeNull()
  })

  it('Undo on a Start sends nothing at all', async () => {
    const { w, seen } = make()
    const commit = vi.fn(async () => {})
    w.offer({ label: 'Printing started', commit })
    await w.undo()
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2)
    expect(commit).not.toHaveBeenCalled()
    expect(seen).toEqual(['Printing started', null])
  })

  it('leaving or the next action sends a held Start at once, once', async () => {
    const { w } = make()
    const commit = vi.fn(async () => {})
    w.offer({ label: 'Printing started', commit })
    await w.flush()
    await vi.advanceTimersByTimeAsync(UNDO_MS * 2)
    expect(commit).toHaveBeenCalledTimes(1)
  })

  it('a new offer sends the held one before it', () => {
    const { w } = make()
    const commit = vi.fn(async () => {})
    w.offer({ label: 'Printing started', commit })
    w.offer({ label: 'Polishing is yours', undo: async () => {} })
    expect(commit).toHaveBeenCalledTimes(1)
    expect(w.current()?.label).toBe('Polishing is yours')
  })

  it('while a Start is being sent it still counts as started, and can no longer be undone', async () => {
    const { w } = make()
    let finish = () => {}
    w.offer({ label: 'Printing started', starting: ['p'], commit: () => new Promise<void>(r => { finish = r }) })
    const sending = w.flush()
    expect(w.current()?.starting).toEqual(['p'])
    await w.undo()
    expect(w.current()).not.toBeNull()
    finish()
    await sending
    expect(w.current()).toBeNull()
  })

  it('a Start the database refuses is reported', async () => {
    const { w, errors } = make()
    w.offer({ label: 'Printing started', commit: async () => { throw new Error('not yours') } })
    await vi.advanceTimersByTimeAsync(UNDO_MS)
    expect(errors).toHaveLength(1)
    expect(w.current()).toBeNull()
  })

  it('Mark done and Take are taken back in the database', async () => {
    const { w } = make()
    const undo = vi.fn(async () => {})
    w.offer({ label: 'Printing done', undo })
    await w.undo()
    expect(undo).toHaveBeenCalledTimes(1)
  })

  it('after the window there is nothing to undo', async () => {
    const { w } = make()
    const undo = vi.fn(async () => {})
    w.offer({ label: 'Printing done', undo })
    await vi.advanceTimersByTimeAsync(UNDO_MS)
    await w.undo()
    expect(undo).not.toHaveBeenCalled()
  })
})

describe('Recent', () => {
  it('the newest first, each once, four at most', () => {
    expect(withRecent(['a', 'b', 'c', 'd'], 'c')).toEqual(['c', 'a', 'b', 'd'])
    expect(withRecent(['a', 'b', 'c', 'd'], 'e')).toEqual(['e', 'a', 'b', 'c'])
  })
})
