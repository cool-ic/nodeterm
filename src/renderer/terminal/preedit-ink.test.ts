// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import type { Terminal } from '@xterm/xterm'
import { installPreeditInk } from './preedit-ink'

it('uses the existing text node, colours just the new suffix, and clears on commit', async () => {
  vi.stubGlobal('CSS', {highlights:new Map()})
  vi.stubGlobal('Highlight', Set)
  vi.stubGlobal('matchMedia', () => ({matches:false}))
  const element = document.createElement('div')
  element.className = 'terminal-paper'
  element.innerHTML = '<textarea></textarea><div class="composition-view"></div>'
  const textarea = element.querySelector('textarea')!
  const view = element.querySelector('div')!
  const dispose = installPreeditInk({element, textarea} as unknown as Terminal)
  try {
    for (const data of ['n','ni','ni']) {
      if (view.textContent !== data) view.textContent = data
      const original = view.firstChild
      textarea.dispatchEvent(new CompositionEvent('compositionupdate',{data}))
      await Promise.resolve()
      expect(view.firstChild).toBe(original)
    }
    expect([...CSS.highlights.get('nt-wet-preedit')!].map(r=>r.toString())).toEqual(['i'])
    textarea.dispatchEvent(new CompositionEvent('compositionend',{data:'你'}))
    expect(CSS.highlights.size).toBe(0)
    expect(textarea.value).toBe('')
  } finally { dispose(); vi.unstubAllGlobals() }
})
