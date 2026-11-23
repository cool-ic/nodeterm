// Typewriter Nocturne demo (MIT), Midnight Study desk rig. Height-normalized
// coordinates preserve the physical cone angle even on a very wide sheet.
import { isPaperTheme } from './themes'
import { useEffect, type RefObject } from 'react'

const outer = Math.cos(37 * Math.PI / 180)
const inner = Math.cos(37 * (1 - .85 * .65) * Math.PI / 180)
const cache = new Map<string, string>()
function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v-a)/(b-a)))
  return t*t*(3-2*t)
}

export function midnightField(aspect: number, intensity: number) {
  const dx = -.34 * aspect, dy = .54, dz = -.7
  const aimDistance = Math.hypot(dx, dy, dz)
  const exposure = intensity * aimDistance ** 3 / -dz
  return (x: number, y: number) => {
    const rx = (x-.84)*aspect, ry = y-.04
    const distance = Math.hypot(rx, ry, dz)
    const cosine = (rx*dx + ry*dy + dz*dz) / (distance*aimDistance)
    const light = 1-Math.exp(-exposure * smooth(outer, inner, cosine) * -dz / distance**3)
    const ambient = Math.max(.55, 1-.5*(.55+.45*intensity)) *
      (1-.3*smooth(.15,1.1,Math.hypot(x-.5,(y-.55)*1.15)))
    // The demo also shades the room at its perimeter.
    const edge = 1-.42*Math.max(0,Math.min(1,(Math.hypot((x-.5)/.85,(y-.45)/.8)-.55)/.45))
    return [1,179/255,92/255].map((t,i) => {
      const room = [20,15,11][i]
      // Our cotton tile already includes the original unlit room tint.
      const channel = edge*((.84+.6*room/255)*ambient+(1-ambient)*light*t)/(.84+.6*[14,14,26][i]/255)
      return 255*(1+Math.min(1,intensity)*(channel-1))
    })
  }
}

function projection(aspect: number, intensity: number): string {
  const key = aspect + '/' + intensity
  const existing = cache.get(key)
  if (existing) return existing
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(8, Math.round(256*Math.min(1,aspect)))
  canvas.height = Math.max(8, Math.round(256*Math.min(1,1/aspect)))
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(canvas.width,canvas.height)
  const field = midnightField(aspect,intensity)
  for (let y=0;y<canvas.height;y++) for(let x=0;x<canvas.width;x++) {
    const i = (y*canvas.width+x)*4
    pixels.data.set(field((x+.5)/canvas.width,(y+.5)/canvas.height),i)
    pixels.data[i+3]=255
  }
  ctx.putImageData(pixels,0,0)
  const url = 'url("' + canvas.toDataURL() + '")'
  if (cache.size >= 32) cache.delete(cache.keys().next().value!)
  cache.set(key,url)
  return url
}

export function useMidnightStudy(ref: RefObject<HTMLDivElement | null>, theme: string, source?: string, strength = 75) {
  useEffect(() => {
    const el = ref.current
    const deskLamp = source === 'desk-lamp' || (theme === 'paper-midnight' && (!source || source === 'auto'))
    if (!el || !isPaperTheme(theme) || !deskLamp || !strength) return
    // ResizeObserver reports local dimensions: canvas zoom, output and scroll do not rebake the light.
    let timer: ReturnType<typeof setTimeout>
    const draw = (w: number,h: number) => {
      if (w>0 && h>0) el.style.setProperty('--midnight-field',projection(Math.max(1/32,Math.round(w/h*32)/32),strength/75))
    }
    draw(el.clientWidth,el.clientHeight)
    const observer = new ResizeObserver(([entry]) => {
      clearTimeout(timer)
      timer=setTimeout(()=>draw(entry.contentRect.width,entry.contentRect.height),80)
    })
    observer.observe(el)
    return () => { clearTimeout(timer); observer.disconnect(); el.style.removeProperty('--midnight-field') }
  },[ref,theme,source,strength])
}
