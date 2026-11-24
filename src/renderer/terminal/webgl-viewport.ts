import type { WebglAddon } from '@xterm/addon-webgl'

interface Renderer {
  _gl: WebGL2RenderingContext
  handleResize(cols: number, rows: number): void
  _setCanvasDevicePixelDimensions(width: number, height: number): void
}

// Chromium can downscale a large drawing buffer while leaving canvas.width and
// height at the requested size. xterm's vertices already describe the full grid
// in normalized coordinates. Map them to the allocated framebuffer; keep the
// nominal glyph/atlas metrics used by its shaders unchanged.
export function installWebglViewport(addon: WebglAddon): boolean {
  const renderer = (addon as unknown as { _renderer?: Renderer })._renderer
  if (!renderer?._gl || typeof renderer.handleResize !== 'function' ||
      typeof renderer._setCanvasDevicePixelDimensions !== 'function') return false
  const gl = renderer._gl
  const sync = () => {
    const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight
    if (width > 0 && height > 0) gl.viewport(0, 0, width, height)
  }
  const resize = renderer.handleResize
  renderer.handleResize = function (cols, rows) {
    resize.call(this, cols, rows)
    sync()
  }
  const observe = renderer._setCanvasDevicePixelDimensions
  renderer._setCanvasDevicePixelDimensions = function (width, height) {
    observe.call(this, width, height)
    sync()
  }
  sync()
  return true
}
