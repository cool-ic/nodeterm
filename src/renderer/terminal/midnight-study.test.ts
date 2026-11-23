import { expect, it } from 'vitest'
import { midnightField } from './midnight-study'

it('keeps the upper-right pool warm and the shadow outside the cone neutral', () => {
  const field = midnightField(1.26, 1)
  const pool = field(.69,.32)
  const edge = field(.96,.09)
  expect(pool[0]).toBeGreaterThan(1.7 * edge[0])
  expect(pool[0] / pool[2]).toBeGreaterThan(1.4)
  expect(edge[0] / edge[2]).toBeLessThan(1.15)
})
it('reprojects wide sheets and reaches unlit paper at zero strength', () => {
  expect(midnightField(3,1)(.2,.2)).not.toEqual(midnightField(.6,1)(.2,.2))
  expect(midnightField(1,0)(.5,.5)).toEqual([255,255,255])
})
