// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import type { Terminal } from '@xterm/xterm'
import { attachCarriageLight } from './carriage-light'
import { paperThemeClass } from './themes'

it('lets every paper choose each source independently', () => {
  for (const stock of ['paper-cotton', 'paper-moonlit', 'paper-midnight']) {
    for (const source of ['carriage','desk-lamp','moonlight'] as const)
      expect(paperThemeClass(stock, source)).toContain('lamp-' + source)
  }
  expect(paperThemeClass('nord', 'carriage')).toBe('')
})

it('moves the lit spot with the visible cursor only in carriage mode', () => {
  const host = document.createElement('div')
  host.innerHTML = '<div><div class="xterm-screen"></div></div>'
  const screen = host.querySelector('.xterm-screen')!
  Object.defineProperties(screen, { clientWidth: { value: 800 }, clientHeight: { value: 400 } })
  const active = { cursorX: 2, cursorY: 4, baseY: 7, viewportY: 7 }
  let paint = () => {}
  const dispose = vi.fn()
  const release = attachCarriageLight({ element: host.firstElementChild, cols: 80, rows: 20,
    buffer: { active }, onRender: (fn: () => void) => { paint = fn; return { dispose } }
  } as unknown as Terminal)
  expect(host.style.getPropertyValue('--carriage-x')).toBe('')
  host.classList.add('lamp-carriage')
  paint()
  expect(host.style.getPropertyValue('--carriage-x')).toBe('25px')
  expect(host.style.getPropertyValue('--carriage-y')).toBe('90px')
  active.cursorX = 19
  paint()
  expect(host.style.getPropertyValue('--carriage-x')).toBe('195px')
  release()
  expect(dispose).toHaveBeenCalledOnce()
})
