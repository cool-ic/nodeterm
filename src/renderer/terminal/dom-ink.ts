import type { IBufferLine } from '@xterm/xterm'

// xterm merges adjacent cells into text nodes. Match its emitted text before
// decorating it, so a stale or custom-painted row never receives a stray mark.
export function inkRowRanges(row: Element, line: IBufferLine, columns: number): Map<number, Range> {
  const ranges = new Map<number, Range>()
  let col = 0
  const scratch = line.getCell(0)
  for (const span of row.children) {
    const node = span.firstChild
    if (!node || node.nodeType !== Node.TEXT_NODE) continue
    const text = (node as Text).data
    for (let offset = 0; offset < text.length;) {
      if (col >= columns) return ranges
      const cell = line.getCell(col, scratch)
      if (!cell || !cell.getWidth()) { col++; continue }
      const chars = cell.isInvisible() ? ' ' : cell.getChars() || ' '
      if (!text.startsWith(chars, offset) && !(chars === ' ' && text[offset] === '\u00a0')) return ranges
      if (!cell.isInverse() && !cell.isInvisible() && chars.trim()) {
        const range = row.ownerDocument.createRange()
        range.setStart(node, offset)
        range.setEnd(node, offset + chars.length)
        ranges.set(col, range)
      }
      offset += chars.length
      col += cell.getWidth()
    }
  }
  return ranges
}

// Only touch this pane's ranges. Multiple terminals may be settling at once.
export class DomInk {
  private active = new Map<Range, string>()
  private rows = new WeakMap<Node, Map<number, Range>>()

  range(row: Element, line: IBufferLine, columns: number, col: number): Range | undefined {
    // xterm replaces the contents of the row on every rendered update.
    const key = row.firstChild
    if (!key) return
    let ranges = this.rows.get(key)
    if (!ranges) {
      ranges = inkRowRanges(row, line, columns)
      this.rows.set(key, ranges)
    }
    return ranges.get(col)
  }

  paint(next: Map<Range, string>): void {
    for (const [range, name] of this.active) {
      if (next.get(range) === name) continue
      const highlight = CSS.highlights.get(name)
      highlight?.delete(range)
      if (highlight?.size === 0) CSS.highlights.delete(name)
    }
    for (const [range, name] of next) {
      if (this.active.get(range) === name) continue
      let highlight = CSS.highlights.get(name)
      if (!highlight) CSS.highlights.set(name, highlight = new Highlight())
      highlight.add(range)
    }
    this.active = next
  }
}
