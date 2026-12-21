/** M9 (lexicon-docs/13 part 3): tidying never changes a well-formed answer and is stable. */
import { describe, expect, it } from 'vitest'
import { plainText, posText, tidyWordHead } from './aiTextFields'

/** Small seeded generator so every run checks the same cases. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}
const POS = ['noun', 'verb', 'adj', 'adv', 'phrase', 'n.', 'v.']
function value(r: () => number): unknown {
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)]
  switch (Math.floor(r() * 8)) {
    case 0: return undefined
    case 1: return null
    case 2: return Math.floor(r() * 3000)
    case 3: return pick(POS)
    case 4: return Array.from({ length: 1 + Math.floor(r() * 3) }, () => pick(POS))
    case 5: return { primary: pick(POS) }
    case 6: return [pick(POS), 7, null, '']
    default: return `/${pick(POS)}/`
  }
}

describe('tidying (M9)', () => {
  const seeds = Array.from({ length: 300 }, (_, i) => i + 1)

  it('plain text is never changed', () => {
    for (const seed of seeds) {
      const r = rng(seed)
      const text = String(value(r) ?? 'x')
      expect(plainText(text)).toBe(text)
      expect(posText(text)).toBe(text)
    }
  })

  it('tidying twice gives the same as tidying once, and always gives text', () => {
    for (const seed of seeds) {
      const r = rng(seed)
      const raw = { correctForm: value(r), phonetic: value(r), pos: value(r) }
      const once = tidyWordHead(structuredClone(raw))
      expect(tidyWordHead(structuredClone(once)), `seed ${seed}`).toEqual(once)
      expect(typeof once.pos).toBe('string')
      expect(typeof once.phonetic).toBe('string')
      expect(once.correctForm === undefined || typeof once.correctForm === 'string').toBe(true)
    }
  })

  it('a list of parts of speech reads the same as the joined text', () => {
    for (const seed of seeds) {
      const r = rng(seed)
      const list = Array.from({ length: 1 + Math.floor(r() * 4) }, () => POS[Math.floor(r() * POS.length)])
      expect(posText(list)).toBe(posText(list.join('/')))
    }
  })
})
