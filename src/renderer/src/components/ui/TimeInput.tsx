/**
 * Time fields in 24-hour time on every computer and phone (2.3.2, lib/time24).
 *
 * Drop-in for the browser's time and date-time fields: the same
 * value strings ("HH:MM", "YYYY-MM-DDTHH:mm") and onChange called with
 * `{ target: { value } }`, so a call site changes only its tag. A value is
 * passed on once it is a whole time; what cannot be read goes back to the last
 * good value when the field is left.
 */
import { useEffect, useState, type InputHTMLAttributes } from 'react'
import { normaliseTime, timeOf, dateOf } from '../../lib/time24'

type Change = (e: { target: { value: string } }) => void
type Rest = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'defaultValue'>

export function TimeInput({ value, onChange, className, ...rest }: Rest & { value: string; onChange: Change }) {
  const [draft, setDraft] = useState(value ?? '')
  useEffect(() => { setDraft(value ?? '') }, [value])

  function commit(text: string) {
    const v = normaliseTime(text)
    if (v === null) { setDraft(value ?? ''); return }
    setDraft(v)
    if (v !== (value ?? '')) onChange({ target: { value: v } })
  }

  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={rest.placeholder ?? '00:00'}
      maxLength={5}
      value={draft}
      onChange={e => {
        const text = e.target.value.replace(/[^\d:.,]/g, '')
        setDraft(text)
        // A complete "HH:MM" is passed on straight away, as a native field does.
        if (/^\d{2}[:.]\d{2}$/.test(text)) {
          const v = normaliseTime(text)
          if (v && v !== value) onChange({ target: { value: v } })
        }
      }}
      onBlur={e => { commit(e.target.value); rest.onBlur?.(e) }}
      onKeyDown={e => { if (e.key === 'Enter') commit((e.target as HTMLInputElement).value); rest.onKeyDown?.(e) }}
      className={`${className ?? ''} tabular-nums`}
    />
  )
}

/** A date and a 24-hour time, for what was a browser date-time field ("YYYY-MM-DDTHH:mm"). */
export function DateTimeInput({ value, onChange, className, required, ...rest }: Rest & { value: string; onChange: Change }) {
  const date = dateOf(value)
  const time = timeOf(value)
  return (
    <div className="flex gap-2">
      <input {...rest} type="date" required={required} value={date} className={`${className ?? ''} flex-1 min-w-0`}
        onChange={e => onChange({ target: { value: e.target.value ? `${e.target.value}T${time || '09:00'}` : '' } })} />
      <TimeInput value={time} required={required} aria-label={rest['aria-label']} className={`${className ?? ''} w-[5.5rem]`}
        onChange={e => { if (date) onChange({ target: { value: `${date}T${e.target.value || '09:00'}` } }) }} />
    </div>
  )
}
