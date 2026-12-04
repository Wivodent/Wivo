/**
 * DEV ONLY (S2, Kevin 2026-12-04): the smile preview's calibration screen.
 * Not for clinics: it is served by `npm run smile:calibrate`
 * (vite.smile-calibrate.config.ts) on this computer only and never built.
 *
 * The setting is relative to each face's own mouth box (shared/smile/tune.ts),
 * so one setting fits every face: the teeth's scale (% of the mouth's width),
 * x (% of its width), the lip line and y (% of its height).
 *
 *   Apply to all faces    the shared setting; every group's and face's own removed
 *   Apply to this group   for the faces of the same sex and age; their own removed
 *   Save for this face    this face's own, over the shared one
 *   Reset to shared       this face back to its group's or the shared setting
 *
 * Display brightness (beside the shade ladder): how light every shade is
 * shown, the chips and the picture alike (shared/smile/shade.ts displayLab):
 * one lift toward white for all 19, so the order and the families stay.
 * "Save brightness" writes it into faces.json, which the app reads.
 *
 * The grid draws all 36 faces with the sliders' setting (or each as saved),
 * so a face where it does not fit stands out; click one to work on it. Every
 * save writes faces.json (the server checks the face and clamps the numbers);
 * the file is committed, and every clinic gets the same faces.
 */
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DISPLAY_LIMITS, SHADE_FAMILIES, SMILE_SHADES, displayOf, groupOf, shadeDisplayLab, shadeHex, type ShadeDisplay, sameTune, smileTeeth, tuneFor, type SmileFace, type TuneScope, type TuneSet } from '@shared/smile'
import { FACES, SHADE_DISPLAY, TUNES, TUNE_LIMITS, tuneOf, type FaceTune } from '../components/TreatmentPlan/smile/faceData'
import { renderSmile } from '../components/TreatmentPlan/smile/smileRender'

// The model comes over IPC in the app; here, from the dev server (config/smileCalibrate.ts).
const w = window as unknown as { wivo?: { getTeethModel?: () => Promise<ArrayBuffer> } }
w.wivo = { ...(w.wivo ?? {}), getTeethModel: () => fetch('/teeth.glb').then(r => r.arrayBuffer()) }

const NAMES = Object.keys(FACES).sort()
const BIG = 560
const CELL = 210
const GRID_SIZE = 384

/** A face's file name back to the face the renderer takes. */
function faceOfName(name: string): SmileFace {
  const [sex, age, tone] = name.split('-')
  return { sex: sex as SmileFace['sex'], age: Number(age) as SmileFace['age'], tone: Number(tone.replace('tone', '')) as SmileFace['tone'], beard: name.endsWith('-beard') }
}
const groupLabel = (g: string): string => g.replace('-', ', ')

const LABELS: Record<keyof FaceTune, string> = {
  scale: 'Scale (% of the mouth width)', x: 'x (% of the mouth width, + right)', lip: 'Lip line (% of the mouth height, + down)', y: 'y from the lip line (% of the mouth height, + down)',
}
const STEP: Record<keyof FaceTune, number> = { scale: 0.5, x: 0.2, y: 0.5, lip: 0.5 }
const FROM: Record<string, string> = { face: 'its own setting', group: 'its group’s setting', all: 'the shared setting' }

/** The mouth and around it, in the grid's cell: the picture (GRID_SIZE) placed so the mouth fills the cell. */
function crop(name: string): { width: number; height: number; img: number; left: number; top: number } {
  const m = FACES[name].mouth
  const span = (m.right - m.left) * 1.5
  const k = CELL / span
  const cx = (m.left + m.right) / 2
  const cy = (m.top + m.bottom) / 2
  const height = Math.round(CELL * 0.55)
  return { width: CELL, height, img: 512 * k, left: -(cx - span / 2) * k, top: -(cy * k - height / 2) }
}

function App() {
  const [set, setSet] = useState<TuneSet>(TUNES)
  const [name, setName] = useState(() => (NAMES.includes(location.hash.slice(1)) ? location.hash.slice(1) : NAMES[0]))
  const [draft, setDraft] = useState<FaceTune>(() => tuneFor(TUNES, name).tune)
  const [shade, setShade] = useState('A1')
  const [display, setDisplay] = useState<ShadeDisplay>(SHADE_DISPLAY)
  const [savedDisplay, setSavedDisplay] = useState<ShadeDisplay>(SHADE_DISPLAY)
  const [pic, setPic] = useState<string | null>(null)
  const [gridMode, setGridMode] = useState<'draft' | 'saved'>('draft')
  const [grid, setGrid] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState('')
  const teeth = useMemo(() => smileTeeth({ view: 'now', missingToday: [], natural: shade, items: [] }), [shade])
  const using = tuneFor(set, name)
  const group = groupOf(name)

  // What is in the file now (the module's copy is from when the page loaded).
  useEffect(() => {
    fetch('/__smile/tune').then(r => r.json()).then((d: { tune: TuneSet; display?: unknown }) => {
      setSet(d.tune); setDraft(tuneFor(d.tune, name).tune)
      const shown = displayOf(d.display); setDisplay(shown); setSavedDisplay(shown)
    }).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { location.hash = name; setDraft(tuneFor(set, name).tune); setMsg('') }, [name]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true
    renderSmile({ face: faceOfName(name), teeth, size: BIG, stamp: name, tune: draft, display })
      .then(url => { if (live) setPic(url) })
      .catch(e => { if (live) setMsg(String(e)) })
    return () => { live = false }
  }, [name, teeth, draft, display])

  // The grid: after the sliders rest, one face at a time; a newer setting stops an older pass.
  const pass = useRef(0)
  useEffect(() => {
    const me = ++pass.current
    const timer = setTimeout(async () => {
      for (const n of NAMES) {
        if (pass.current !== me) return
        try {
          const url = await renderSmile({ face: faceOfName(n), teeth, size: GRID_SIZE, stamp: '', tune: gridMode === 'draft' ? draft : tuneFor(set, n).tune, display })
          if (pass.current === me) setGrid(g => ({ ...g, [n]: url }))
        } catch { /* a face that cannot be drawn stays empty */ }
      }
    }, 500)
    return () => clearTimeout(timer)
  }, [draft, set, teeth, gridMode, display])

  const dirty = !sameTune(draft, using.tune)
  const inGroup = NAMES.filter(n => groupOf(n) === group)
  const save = async (scope: TuneScope) => {
    if (scope === 'all') {
      const own = Object.keys(set.faces).length
      const groups = Object.keys(set.groups).length
      if ((own || groups) && !confirm(`Apply to all faces removes ${groups} group setting(s) and ${own} face setting(s). Continue?`)) return
    }
    if (scope === 'group') {
      const own = inGroup.filter(n => set.faces[n]).length
      if (own && !confirm(`Apply to ${groupLabel(group)} removes ${own} face setting(s) in that group. Continue?`)) return
    }
    const res = await fetch('/__smile/tune', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scope, name, tune: draft }) })
    const body = (await res.json()) as { tune?: TuneSet; error?: string }
    if (!res.ok || !body.tune) { setMsg(`Not saved: ${body.error ?? res.status}`); return }
    setSet(body.tune)
    setDraft(tuneFor(body.tune, name).tune)
    setMsg({ all: 'Saved for all faces', group: `Saved for ${groupLabel(group)}`, face: `Saved for ${name} only`, reset: `${name} uses the shared setting again` }[scope] + ' (faces.json)')
  }
  const saveDisplay = async () => {
    const res = await fetch('/__smile/display', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ display }) })
    const body = (await res.json()) as { display?: ShadeDisplay; error?: string }
    if (!res.ok || !body.display) { setMsg(`Not saved: ${body.error ?? res.status}`); return }
    setDisplay(body.display); setSavedDisplay(body.display)
    setMsg(`Display brightness ${body.display.lift} saved (faces.json)`)
  }
  const go = (d: number) => setName(NAMES[(NAMES.indexOf(name) + d + NAMES.length) % NAMES.length])
  const btn = { padding: '4px 10px' } as const

  return (
    <div style={{ padding: 16, font: '14px system-ui, sans-serif', color: '#111' }}>
      <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
        <div>
          {pic ? <img src={pic} width={BIG} height={BIG} alt={name} style={{ display: 'block', background: '#eee' }} /> : <div style={{ width: BIG, height: BIG, background: '#eee' }} />}
        </div>
        <div style={{ width: 380 }}>
          <h1 style={{ fontSize: 18, margin: '0 0 4px' }}>Smile calibration (dev only)</h1>
          <p style={{ margin: '0 0 4px' }}><b>{name}</b> · group {groupLabel(group)}</p>
          <p style={{ margin: '0 0 12px', color: '#555' }} data-calibrate-using>Uses {FROM[using.from]}{dirty ? ' (changed, not saved)' : ''}</p>
          {(['scale', 'x', 'lip', 'y'] as (keyof FaceTune)[]).map(k => (
            <label key={k} style={{ display: 'block', marginBottom: 10 }}>
              {LABELS[k]}: <b>{draft[k]}</b>
              <input type="range" min={TUNE_LIMITS[k][0]} max={TUNE_LIMITS[k][1]} step={STEP[k]} value={draft[k]} style={{ width: '100%' }}
                onChange={e => setDraft(t => tuneOf({ ...t, [k]: Number(e.target.value) }))} />
            </label>
          ))}
          <label style={{ display: 'block', marginBottom: 12 }}>
            Shade (to look at only, not saved){' '}
            <select value={shade} onChange={e => setShade(e.target.value)}>{SMILE_SHADES.map(s => <option key={s}>{s}</option>)}</select>
          </label>
          {/* Display brightness, beside the ladder it changes: the chips and the picture alike. */}
          <label style={{ display: 'block', marginBottom: 6 }} data-calibrate-display>
            Display brightness (lift toward white, %): <b>{display.lift}</b>
            {display.lift !== savedDisplay.lift ? ' (changed, not saved)' : ''}
            <input type="range" min={DISPLAY_LIMITS.lift[0]} max={DISPLAY_LIMITS.lift[1]} step={0.5} value={display.lift} style={{ width: '100%' }}
              onChange={e => setDisplay(displayOf({ lift: Number(e.target.value) }))} />
          </label>
          <p style={{ margin: '0 0 6px', fontSize: 12, color: '#555' }}>
            Shown L*: {['0M1', 'A1', 'C4'].map(c => `${c} ${shadeDisplayLab(c, display).L.toFixed(1)} ${shadeHex(c, display)}`).join(' · ')}
          </p>
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <button type="button" style={btn} onClick={() => void saveDisplay()} disabled={display.lift === savedDisplay.lift} data-calibrate-display-save>Save brightness</button>
            <button type="button" style={btn} onClick={() => setDisplay(savedDisplay)} disabled={display.lift === savedDisplay.lift}>Undo brightness</button>
          </div>
          {/* The shade ladder: all 19, bleached 0M first, each family on its own row (shared/smile/shade.ts). */}
          <div style={{ marginBottom: 12 }} data-calibrate-ladder>
            {SHADE_FAMILIES.map(f => (
              <div key={f.family} style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
                <span style={{ width: 28, fontSize: 11, fontWeight: 600, color: '#555' }}>{f.family}</span>
                {f.shades.map(s => (
                  <button key={s} type="button" title={s} onClick={() => setShade(s)}
                    style={{ width: 40, height: 34, padding: 0, fontSize: 10, background: shadeHex(s, display), border: s === shade ? '2px solid #0f766e' : '1px solid rgba(0,0,0,.15)', cursor: 'pointer' }}>
                    {s}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={btn} onClick={() => void save('all')} data-calibrate-all>Apply to all faces</button>
            <button type="button" style={btn} onClick={() => void save('group')} data-calibrate-group>Apply to this group ({groupLabel(group)})</button>
            <button type="button" style={btn} onClick={() => void save('face')} disabled={!dirty && using.from === 'face'} data-calibrate-face>Save for this face only</button>
            <button type="button" style={btn} onClick={() => void save('reset')} disabled={using.from !== 'face'} data-calibrate-reset>Reset to shared</button>
            <button type="button" style={btn} onClick={() => setDraft(using.tune)} disabled={!dirty}>Undo changes</button>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button type="button" style={btn} onClick={() => go(-1)}>← Previous</button>
            <button type="button" style={btn} onClick={() => go(1)}>Next →</button>
          </div>
          <p style={{ color: msg.startsWith('Not') ? '#b91c1c' : '#065f46', minHeight: 20 }}>{msg}</p>
          <p style={{ color: '#555', fontSize: 12 }}>
            Shared: {JSON.stringify(set.all)}<br />
            Groups: {Object.keys(set.groups).map(groupLabel).join('; ') || 'none'}<br />
            Faces with their own: {Object.keys(set.faces).join(', ') || 'none'}
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 16, margin: '20px 0 8px' }}>
        <h2 style={{ fontSize: 16, margin: 0 }}>All faces</h2>
        <label><input type="radio" checked={gridMode === 'draft'} onChange={() => setGridMode('draft')} /> with the sliders&apos; setting</label>
        <label><input type="radio" checked={gridMode === 'saved'} onChange={() => setGridMode('saved')} /> each as saved</label>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, ${CELL}px)`, gap: 10 }} data-calibrate-grid>
        {NAMES.map(n => {
          const c = crop(n)
          const from = tuneFor(set, n).from
          return (
            <button key={n} type="button" onClick={() => { setName(n); scrollTo({ top: 0, behavior: 'smooth' }) }}
              style={{ padding: 0, border: n === name ? '3px solid #0f766e' : '1px solid #ccc', background: '#fff', textAlign: 'left', cursor: 'pointer' }}
              data-calibrate-cell={n}>
              <div style={{ position: 'relative', width: c.width, height: c.height, overflow: 'hidden', background: '#eee' }}>
                {grid[n] && <img src={grid[n]} alt="" style={{ position: 'absolute', width: c.img, height: c.img, left: c.left, top: c.top, maxWidth: 'none' }} />}
              </div>
              <div style={{ fontSize: 11, padding: '2px 4px' }}>
                {n}
                {from !== 'all' && <b style={{ color: '#b45309' }}> · {from === 'face' ? 'own' : 'group'}{gridMode === 'draft' ? ' (not shown)' : ''}</b>}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
