// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { Terminal } from '@xterm/headless'
import { inkRowRanges } from './dom-ink'

it('anchors ink to xterm text across wide cells, merged spans and combining marks', async () => {
  const term = new Terminal({ cols: 20, rows: 2, allowProposedApi: true })
  try {
    await new Promise<void>(resolve => term.write('中Ae\u0301B', resolve))
    const row = document.createElement('div')
    for (const text of ['中', 'Ae\u0301B']) {
      const span = document.createElement('span')
      span.textContent = text
      row.append(span)
    }
    const line = term.buffer.active.getLine(0)!
    const marks = inkRowRanges(row, line, term.cols)
    expect([...marks].map(([col, range]) => [col, range.toString()])).toEqual([[0, '中'], [2, 'A'], [3, 'e\u0301'], [4, 'B']])
    expect(marks.get(4)?.startContainer).toBe(row.lastChild?.firstChild)
    row.lastChild!.textContent = 'different'
    expect([...inkRowRanges(row, line, term.cols).keys()]).toEqual([0])
  } finally { term.dispose() }
})
