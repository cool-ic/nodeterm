import type { Terminal } from '@xterm/xterm'

/** Anchor the lamp in local CSS pixels so canvas zoom moves the lamp with the text. */
export function attachCarriageLight(term: Terminal): () => void {
  const screen = term.element?.querySelector<HTMLElement>('.xterm-screen')
  const host = term.element?.parentElement
  if (!screen || !host) return () => {}
  const update = () => {
    if (!host.classList.contains('lamp-carriage')) return
    const b = term.buffer.active
    const row = Math.max(0, Math.min(term.rows - 1, b.baseY + b.cursorY - b.viewportY))
    const write = (key: string, value: number) => {
      const px = Math.round(value) + 'px'
      if (host.style.getPropertyValue(key) !== px) host.style.setProperty(key, px)
    }
    write('--carriage-x', term.element!.offsetLeft + screen.offsetLeft + (Math.min(b.cursorX, term.cols - 1) + .5) * screen.clientWidth / term.cols)
    write('--carriage-y', term.element!.offsetTop + screen.offsetTop + (row + .5) * screen.clientHeight / term.rows)
  }
  const renders = term.onRender(update)
  const observer = new MutationObserver(update)
  observer.observe(host, { attributes: true, attributeFilter: ['class'] })
  update()
  return () => { renders.dispose(); observer.disconnect() }
}
