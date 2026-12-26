/** Small, but still readable when the whole drawing is on screen. */
const SHARE = 0.01

/** Text this many times smaller than the other text in a drawing is hard to see. */
const MUCH_SMALLER = 4
export const isTiny = (height: number, usual: number) => height * MUCH_SMALLER < usual

/**
 * A height that suits the drawing: the one most of its text has, or else that of its dimensions. Many drawings only
 * have a dimension style for paper, so when that is far too small it is a round number for the size of the drawing.
 */
export function usualHeight(texts: { height: number }[], drawingSize: number, dimHeight = 0): number {
  const counts = new Map<number, number>()
  for (const { height } of texts) if (height > 0) counts.set(height, (counts.get(height) ?? 0) + 1)
  const [usual] = [...counts].sort((a, b) => b[1] - a[1])
  if (usual) return usual[0]
  const round = Number((drawingSize > 0 ? drawingSize * SHARE : 1).toPrecision(1))
  return dimHeight > 0 && !isTiny(dimHeight, round) ? dimHeight : round
}
