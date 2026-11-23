import type { Box } from './placement'

/** Match the left edge and the 16-unit stack gap within six screen pixels. */
export function stationSnap(box: Box, others: Box[], zoom: number) {
  const tolerance = 6 / zoom
  let edge: Box | undefined
  let row: number | undefined
  for (const other of others) {
    const dy = Math.max(other.y - box.y - box.h, box.y - other.y - other.h, 0)
    if (dy <= 96 / zoom && Math.abs(other.x - box.x) <= tolerance &&
        (!edge || Math.abs(other.x - box.x) < Math.abs(edge.x - box.x))) edge = other
    if (other.x + other.w <= box.x || box.x + box.w <= other.x) continue
    for (const y of [other.y + other.h + 16, other.y - box.h - 16]) {
      if (Math.abs(y - box.y) <= tolerance && (row === undefined || Math.abs(y - box.y) < Math.abs(row - box.y))) row = y
    }
  }
  const x = edge?.x ?? box.x
  const y = row ?? box.y
  return {
    x, y,
    guide: (edge ? `M ${x} ${Math.min(y, edge.y)} V ${Math.max(y + box.h, edge.y + edge.h)} ` : '') +
      (row !== undefined ? `M ${x} ${row} h ${box.w}` : '')
  }
}
