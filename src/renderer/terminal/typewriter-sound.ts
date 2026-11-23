import { TypewriterSounds } from './nocturne/sound-engine'
/** Decorative keyboard feedback only: no terminal input/output subscriptions or text storage. */
export type Strike = 'key' | 'space' | 'return' | 'backspace' | 'compose' | 'select' | 'commit'

export function strikeForKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'isComposing'>): Strike | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return null
  if (e.key === 'Enter') return 'return'
  if (e.key === 'Backspace' || e.key === 'Delete') return 'backspace'
  if (e.key === ' ') return 'space'
  return [...e.key].length === 1 ? 'key' : null
}

export function typewriterVolume(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) / 100 : 0.25
}

/** One upstream sound engine per renderer. No audio work is queued behind terminal input. */
export class TypewriterSound {
  private engine = new TypewriterSounds(['key', 'space', 'return', 'backspace', 'select', 'commit'])
  private lastAt = -Infinity
  constructor() {
    if (typeof OfflineAudioContext !== 'undefined') this.engine.configure({ sound: true, volume: 0.25, voice: 'standard', variation: 0.65 })
  }
  play(kind: Strike, volume: number): void {
    if (volume <= 0 || typeof AudioContext === 'undefined' || typeof OfflineAudioContext === 'undefined') return
    const now = performance.now()
    if (kind !== 'commit' && now - this.lastAt < 28) return
    this.lastAt = now
    try {
      this.engine.configure({ sound: true, volume: Math.max(0, Math.min(1, volume)), voice: 'standard', variation: 0.65 })
      this.engine.play(kind === 'compose' ? 'key' : kind, { gain: kind === 'compose' ? 0.68 : 1 })
    } catch { /* Audio is optional, input is not. */ }
  }
  close(): void { this.engine.close() }
  dispose(): void { this.engine.dispose() }
}

export function installTypewriterSound(doc: Document, play: (kind: Strike) => void): () => void {
  const isTerminal = (target: EventTarget | null): target is HTMLElement =>
    target instanceof HTMLElement && target.matches('.xterm-helper-textarea, .paper-markdown__source .cm-content[contenteditable="true"]') &&
    doc.activeElement === target && !target.closest('.settings-term-preview') &&
    !target.closest('[inert], [aria-hidden="true"]') && doc.visibilityState === 'visible' && doc.hasFocus()
  const composing = new WeakMap<EventTarget, string>()
  const key = (e: KeyboardEvent) => {
    if (!e.isTrusted || !isTerminal(e.target) || composing.has(e.target) || e.keyCode === 229) return
    const kind = strikeForKey(e)
    if (kind) play(kind)
  }
  const start = (e: CompositionEvent) => {
    if (e.isTrusted && isTerminal(e.target)) composing.set(e.target, '')
  }
  const update = (e: CompositionEvent) => {
    if (!e.isTrusted || !isTerminal(e.target)) return
    const previous = composing.get(e.target) ?? ''
    if (previous === e.data) return
    composing.set(e.target, e.data)
    // Adapted from Nocturne compositionKind (MIT): compare code points, not UTF-16 units.
    const delta = Array.from(e.data).length - Array.from(previous).length
    if (delta > 0 && e.data.startsWith(previous)) play('compose')
    else if (delta < 0 && previous.startsWith(e.data)) play('backspace')
    else play('select')
  }
  const commit = (e: CompositionEvent) => {
    if (!e.target) return
    composing.delete(e.target)
    if (e.isTrusted && e.data && isTerminal(e.target)) play('commit')
  }
  const blur = (e: FocusEvent) => { if (e.target) composing.delete(e.target) }
  const options = { capture: true, passive: true }
  doc.addEventListener('keydown', key, options)
  doc.addEventListener('compositionstart', start, options)
  doc.addEventListener('compositionupdate', update, options)
  doc.addEventListener('compositionend', commit, options)
  doc.addEventListener('focusout', blur, options)
  return () => {
    doc.removeEventListener('keydown', key, true)
    doc.removeEventListener('compositionstart', start, true)
    doc.removeEventListener('compositionupdate', update, true)
    doc.removeEventListener('compositionend', commit, true)
    doc.removeEventListener('focusout', blur, true)
  }
}
