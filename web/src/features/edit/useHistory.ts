import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { leaves } from '../../../shared/matrix.ts'
import type { EditAction, EditRequest } from '../../../shared/types.ts'
import { api } from '../../lib/api.ts'
import type { Doc } from '../../lib/types.ts'
import { canRedo, canUndo, currentOf, isUnsaved, markSaved, pushVersion, startHistory, step, type History, type Version } from './history.ts'

const forget = (docs: Doc[]) => docs.forEach((doc) => api.forget(doc.id))

/** What to remember about an edit. `handles` are the objects that the CLI did change. */
function difference(action: EditAction, handles: string[]): Partial<Version> {
  if (action.op === 'add') return { added: action }
  if (action.op === 'set') {
    const { op: _, ...settings } = action
    return { set: { handles, settings } }
  }
  return leaves(action) ? { gone: handles } : {}
}

/** The open drawing with all its versions. Versions that can no longer be reached are deleted from the disk. */
export function useHistory() {
  const [history, setHistory] = useState<History | null>(null)
  // An edit takes a moment, so its answer must look at the versions as they are then, not as they were at the click.
  const latest = useRef(history)
  const change = (next: History) => {
    latest.current = next
    setHistory(next)
  }
  /** The changes of this drawing that are still on their way. */
  const coming = useRef({ count: 0, last: Promise.resolve() })
  const [changes, setChanges] = useState(0)
  const unsaved = history !== null && (changes > 0 || isUnsaved(history))

  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  const onLeave = useEffectEvent((event: PageTransitionEvent) => {
    // A persisted page can come back with the Back button, and still needs its drawing.
    if (!event.persisted && history) forget(history.versions)
  })
  useEffect(() => {
    window.addEventListener('pagehide', onLeave)
    return () => window.removeEventListener('pagehide', onLeave)
  }, [])

  const move = (by: 1 | -1) => latest.current && change(step(latest.current, by))
  return {
    history,
    doc: history && currentOf(history),
    unsaved,
    /** True when the drawing on screen is not the file that was opened. */
    edited: history !== null && (changes > 0 || currentOf(history).id !== history.root),
    canUndo: history !== null && canUndo(history),
    canRedo: history !== null && canRedo(history),
    undo: () => move(-1),
    redo: () => move(1),
    open: (doc: Doc) => {
      if (latest.current) forget(latest.current.versions)
      coming.current = { count: 0, last: Promise.resolve() }
      setChanges(0)
      change(startHistory(doc))
    },
    /** A change that begins now or later. Until it is over, the drawing has something to save. */
    expect: (work: Promise<unknown>) => {
      const mine = coming.current
      const count = (by: number) => {
        mine.count += by
        if (mine === coming.current) setChanges(mine.count)
      }
      count(1)
      const done = () => count(-1)
      mine.last = work.then(done, done)
    },
    /** Changes the newest version and returns the handles the CLI left alone. Null when the drawing with this `root` is not open any more. */
    apply: async (request: EditRequest, root: string) => {
      const isClosed = () => latest.current!.root !== root
      if (isClosed()) return null
      const answer = await api.edit(currentOf(latest.current!).id, request).catch((error: unknown) => {
        // Nobody waits for it, and its drawing is gone.
        if (isClosed()) return null
        throw error
      })
      if (!answer) return null
      const { doc, skipped } = answer
      if (isClosed()) {
        forget([doc])
        return null
      }
      const { action, targets } = request
      const left = new Set(skipped)
      const changed = targets.flatMap(({ handle_hex }) => (left.has(handle_hex) ? [] : [handle_hex]))
      const { history: next, dropped } = pushVersion(latest.current!, { ...doc, ...difference(action, changed) })
      forget(dropped)
      change(next)
      return skipped
    },
    /** Saves the drawing on screen as a new file, and returns its name. */
    save: async () => {
      // They come one after another, so the last one is the end of all.
      await coming.current.last
      const { id } = currentOf(latest.current!)
      const name = await api.export(id, { kind: 'drawing', layout: 'Model', notes: [], includeAudit: false })
      change(markSaved(latest.current!, id))
      return name
    },
  }
}
export type Edits = ReturnType<typeof useHistory>
