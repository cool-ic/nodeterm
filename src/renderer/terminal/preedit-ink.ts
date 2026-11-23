import type { Terminal } from '@xterm/xterm'

/** Colour only the changed suffix on xterm's own composition text node. Never write its DOM,
 * textarea value, selection or geometry; the IME uses those to anchor its candidate window. */
export function installPreeditInk(term: Terminal): () => void {
  const view = term.element?.querySelector<HTMLElement>('.composition-view')
  const input = term.textarea
  if (!view || !input || !globalThis.CSS?.highlights || typeof Highlight === 'undefined') return () => {}
  const name = 'nt-wet-preedit'
  const highlights = CSS.highlights
  let range: Range | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let previous = ''
  let revision = 0
  const clear = () => {
    revision++
    clearTimeout(timer)
    if (range) {
      const active = highlights.get(name)
      active?.delete(range)
      if (active?.size === 0) highlights.delete(name)
      range = undefined
    }
  }
  const reset = () => { clear(); previous = '' }
  const update = (e: CompositionEvent) => {
    const text = e.data
    if (text === previous) return
    clear()
    let start = 0
    for (const cp of previous) {
      if (!text.startsWith(cp, start)) break
      start += cp.length
    }
    previous = text
    if (start === text.length || !view.closest('.terminal-paper') || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const pending = revision
    queueMicrotask(() => {
      const node = view.firstChild
      if (pending !== revision || node?.nodeType !== Node.TEXT_NODE || node.textContent !== text) return
      range = document.createRange()
      range.setStart(node, start)
      range.setEnd(node, text.length)
      const active = highlights.get(name) ?? new Highlight()
      active.add(range)
      highlights.set(name, active)
      timer = setTimeout(clear, 190)
    })
  }
  input.addEventListener('compositionstart', reset)
  input.addEventListener('compositionupdate', update)
  input.addEventListener('compositionend', reset)
  input.addEventListener('blur', reset)
  return () => {
    reset()
    input.removeEventListener('compositionstart', reset)
    input.removeEventListener('compositionupdate', update)
    input.removeEventListener('compositionend', reset)
    input.removeEventListener('blur', reset)
  }
}
