/**
 * "Undo" for a few seconds after a step button. One offer at a time.
 *
 * Two kinds:
 *  - done already (Mark done, Take): Undo calls `undo`, which takes it back in
 *    the database (undo_job_node_done, give_back_job_step);
 *  - held (Start): the database has no un-start, so nothing is sent until the
 *    window closes. Undo then simply sends nothing. `flush` sends it at once:
 *    another action, leaving the job, the app going to the background.
 *
 * No React and no database here (undoWindow.test.ts).
 */
export const UNDO_MS = 5000

export interface UndoOffer {
  /** What happened, for the person: "Printing started". */
  label: string
  /** Held: sent when the window closes, not before. */
  commit?: () => Promise<unknown>
  /** Done already: how it is taken back. */
  undo?: () => Promise<unknown>
  /** Steps that count as started while a held Start waits (mobile/jobButton `starting`). */
  starting?: readonly string[]
}

export interface UndoWindow {
  current(): UndoOffer | null
  /** A new offer. One already waiting is settled first: a held one is sent. */
  offer(o: UndoOffer): void
  undo(): Promise<void>
  /** Sends a held offer now and closes the window. */
  flush(): Promise<void>
}

export function createUndoWindow(o: {
  ms?: number
  onChange: (offer: UndoOffer | null) => void
  onError: (e: unknown) => void
}): UndoWindow {
  let current: UndoOffer | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  const clear = () => {
    if (timer) clearTimeout(timer)
    timer = null
  }
  const close = () => {
    clear()
    current = null
    o.onChange(null)
  }
  const flush = async () => {
    const held = current
    clear()
    if (!held) return
    if (!held.commit) { close(); return }
    // Off the clock while it is sent, but still the current offer: the button
    // keeps reading "started" until the database has it.
    const commit = held.commit
    held.commit = undefined
    held.undo = undefined
    try { await commit() } catch (e) { o.onError(e) }
    if (current === held) close()
  }

  return {
    current: () => current,
    offer(next) {
      if (current?.commit) void flush()
      clear()
      current = { ...next }
      o.onChange(current)
      timer = setTimeout(() => { void flush() }, o.ms ?? UNDO_MS)
    },
    async undo() {
      const offer = current
      if (!offer || (!offer.commit && !offer.undo)) return
      close()
      if (offer.commit) return
      try { await offer.undo?.() } catch (e) { o.onError(e) }
    },
    flush,
  }
}
