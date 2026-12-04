/**
 * DEV ONLY (S2, Kevin 2026-12-04): the smile preview's calibration screen.
 * Not for clinics: it is served by `npm run smile:calibrate`
 * (vite.smile-calibrate.config.ts) on this computer only and never built.
 *
 * One face at a time, drawn by the app's own renderer (smileRender.ts) with
 * the sliders' tune instead of the saved one: the teeth's scale, x and y and
 * the upper lip's line. Save writes the face's tune into faces.json (the
 * server checks the face and clamps the numbers); the file is committed, and
 * every clinic gets the same faces.
 */
import { StrictMode, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SMILE_SHADES, smileTeeth, type SmileFace } from '@shared/smile'
import { FACES, NO_TUNE, TUNE_LIMITS, tuneOf, type FaceTune } from '../components/TreatmentPlan/smile/faceData'
import { renderSmile } from '../components/TreatmentPlan/smile/smileRender'

// The model comes over IPC in the app; here, from the dev server (config/smileCalibrate.ts).
const w = window as unknown as { wivo?: { getTeethModel?: () => Promise<ArrayBuffer> } }
w.wivo = { ...(w.wivo ?? {}), getTeethModel: () => fetch('/teeth.glb').then(r => r.arrayBuffer()) }

const NAMES = Object.keys(FACES).sort()
const SIZE = 640

/** A face's file name back to the face the renderer takes. */
function faceOfName(name: string): SmileFace {
  const [sex, age, tone] = name.split('-')
  return { sex: sex as SmileFace['sex'], age: Number(age) as SmileFace['age'], tone: Number(tone.replace('tone', '')) as SmileFace['tone'], beard: name.endsWith('-beard') }
}

const LABELS: Record<keyof FaceTune, string> = {
  scale: 'Scale (times the mouth width)', x: 'x (px, + to the right)', y: 'y (px from the lip line, + down)', lip: 'Lip line (px, + down)',
}
const STEP: Record<keyof FaceTune, number> = { scale: 0.01, x: 0.5, y: 0.5, lip: 0.5 }

function App() {
  const [name, setName] = useState(() => (NAMES.includes(location.hash.slice(1)) ? location.hash.slice(1) : NAMES[0]))
  // What is saved, as this page knows it (the module's copy is from when the page loaded).
  const [saved, setSaved] = useState<Record<string, FaceTune>>(() => Object.fromEntries(NAMES.map(n => [n, FACES[n].tune])))
  const [tune, setTune] = useState<FaceTune>(saved[name])
  const [shade, setShade] = useState('A1')
  const [pic, setPic] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const teeth = useMemo(() => smileTeeth({ view: 'now', missingToday: [], natural: shade, items: [] }), [shade])

  useEffect(() => { location.hash = name; setTune(saved[name]); setMsg('') }, [name]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let live = true
    renderSmile({ face: faceOfName(name), teeth, size: SIZE, stamp: name, tune })
      .then(url => { if (live) setPic(url) })
      .catch(e => { if (live) setMsg(String(e)) })
    return () => { live = false }
  }, [name, teeth, tune])

  const dirty = JSON.stringify(tune) !== JSON.stringify(saved[name])
  const save = async () => {
    const res = await fetch('/__smile/tune', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, tune }) })
    if (!res.ok) { setMsg(`Not saved: ${await res.text()}`); return }
    const { tune: t } = (await res.json()) as { tune: FaceTune }
    setSaved(s => ({ ...s, [name]: t }))
    setTune(t)
    setMsg(`Saved ${name} to faces.json`)
  }
  const go = (d: number) => setName(NAMES[(NAMES.indexOf(name) + d + NAMES.length) % NAMES.length])

  return (
    <div style={{ display: 'flex', gap: 24, padding: 16, font: '14px system-ui, sans-serif' }}>
      <div style={{ width: 220, maxHeight: '95vh', overflow: 'auto' }}>
        {NAMES.map(n => (
          <button key={n} type="button" onClick={() => setName(n)}
            style={{ display: 'block', width: '100%', textAlign: 'left', padding: '3px 6px', border: 0, background: n === name ? '#0f766e' : 'transparent', color: n === name ? '#fff' : '#111' }}>
            {n}{JSON.stringify(saved[n]) !== JSON.stringify(NO_TUNE) ? ' *' : ''}
          </button>
        ))}
      </div>
      <div>
        {pic ? <img src={pic} width={SIZE} height={SIZE} alt={name} style={{ display: 'block', background: '#eee' }} /> : <div style={{ width: SIZE, height: SIZE, background: '#eee' }} />}
      </div>
      <div style={{ width: 320 }}>
        <h1 style={{ fontSize: 18, margin: '0 0 4px' }}>Smile calibration (dev only)</h1>
        <p style={{ margin: '0 0 12px', color: '#555' }}>{name} · * = has a saved tune</p>
        {(Object.keys(LABELS) as (keyof FaceTune)[]).map(k => (
          <label key={k} style={{ display: 'block', marginBottom: 12 }}>
            {LABELS[k]}: <b>{tune[k]}</b>
            <input type="range" min={TUNE_LIMITS[k][0]} max={TUNE_LIMITS[k][1]} step={STEP[k]} value={tune[k]} style={{ width: '100%' }}
              onChange={e => setTune(t => tuneOf({ ...t, [k]: Number(e.target.value) }))} />
          </label>
        ))}
        <label style={{ display: 'block', marginBottom: 12 }}>
          Shade (to look at only, not saved){' '}
          <select value={shade} onChange={e => setShade(e.target.value)}>
            {SMILE_SHADES.map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => void save()} disabled={!dirty}>Save</button>
          <button type="button" onClick={() => setTune(saved[name])} disabled={!dirty}>Undo changes</button>
          <button type="button" onClick={() => setTune({ ...NO_TUNE })}>Reset to none</button>
          <button type="button" onClick={() => go(-1)}>← Previous</button>
          <button type="button" onClick={() => go(1)}>Next →</button>
        </div>
        <p style={{ color: msg.startsWith('Not') ? '#b91c1c' : '#065f46' }}>{msg}</p>
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
