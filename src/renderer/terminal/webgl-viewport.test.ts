import { expect, it, vi } from 'vitest'
import type { WebglAddon } from '@xterm/addon-webgl'
import { installWebglViewport } from './webgl-viewport'

it('uses the allocated buffer on attach, logical resize and device-pixel resize', () => {
  const gl = { drawingBufferWidth: 4729, drawingBufferHeight: 7015, viewport: vi.fn() }
  const renderer = { _gl: gl, handleResize: vi.fn(), _setCanvasDevicePixelDimensions: vi.fn() }
  expect(installWebglViewport({ _renderer: renderer } as unknown as WebglAddon)).toBe(true)
  expect(gl.viewport).toHaveBeenLastCalledWith(0, 0, 4729, 7015)
  gl.drawingBufferWidth = 3920; gl.drawingBufferHeight = 2574
  renderer.handleResize(140, 39)
  expect(gl.viewport).toHaveBeenLastCalledWith(0, 0, 3920, 2574)
  gl.drawingBufferWidth = 4729; gl.drawingBufferHeight = 7015
  renderer._setCanvasDevicePixelDimensions(5096, 7560)
  expect(gl.viewport).toHaveBeenLastCalledWith(0, 0, 4729, 7015)
})
