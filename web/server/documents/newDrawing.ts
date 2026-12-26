import { rm } from 'node:fs/promises'
import path from 'node:path'
import { NEW_UNITS, type NewUnits } from '../../shared/blankSheet.ts'
import { CliError, runCli } from '../cli/run.ts'
import { createDoc, type StoredDoc } from './store.ts'

/** The same name that AutoCAD gives. */
const NAME = 'Drawing1.dwg'
/** About how big an empty drawing is. */
const BYTES = 32 * 1024
/** For the text of dimensions: 2.5 mm on paper at 1:100, and 3/32 of an inch at 1/8" = 1'-0". The page and the AI use it for other text too. */
const TEXT_HEIGHT: Record<NewUnits, number> = { mm: 250, in: 9 }
/** AutoCAD's colour numbers, and line weights in hundredths of a millimeter. */
const LAYERS = [
  { name: 'Wall', color: 7, lineweight: 50 },
  { name: 'Door', color: 30, lineweight: 25 },
  { name: 'Window', color: 4, lineweight: 25 },
  { name: 'Furniture', color: 9, lineweight: 18 },
  { name: 'Dimension', color: 3, lineweight: 18 },
  { name: 'Text', color: 2, lineweight: 25 },
]

export function unitsOf(value: unknown): NewUnits {
  const units = NEW_UNITS.find((known) => known === value)
  if (!units) throw new CliError('BAD_REQUEST', 'A new drawing needs a unit.')
  return units
}

/** An empty drawing. The CLI makes none without an object, so it makes one with a line and then deletes that line. */
export const addNew = (units: NewUnits, signal?: AbortSignal): Promise<StoredDoc> =>
  createDoc(NAME, { bytes: BYTES, isNew: true }, async (file) => {
    const first = path.join(path.dirname(file), 'first.dwg')
    const write = (args: string[], input: object) => runCli(['annotate', ...args], { signal, input: JSON.stringify(input) })
    const line = { type: 'line', from: [0, 0], to: [1, 0] }
    const { snapshot_version, entities } = await write(['--create', '-', `--out=${first}`], { units, dimension_height: TEXT_HEIGHT[units], layers: LAYERS, entities: [line] })
    const [made] = entities as { handle_hex: string; etype: string }[]
    await write([first, '--edit', '-', `--out=${file}`], { snapshot_version, operations: [{ op: 'delete', handle_hex: made!.handle_hex, etype: made!.etype }] })
    await rm(first)
  })
