/**
 * P1 and M10 (lexicon-docs/13 part 4): a part of speech written as one string
 * is split into separate labels, whatever separator the AI used.
 */
import { describe, expect, it } from 'vitest'
import { posColorKey, posLabels } from './aiTextFields'

describe('posLabels (P1)', () => {
  it('(control) "noun/verb" gives two labels', () => {
    expect(posLabels('noun/verb')).toEqual(['noun', 'verb'])
  })

  it.each([
    ['noun; verb (slang)', ['noun', 'verb (slang)']],
    ['noun, verb', ['noun', 'verb']],
    ['noun | verb', ['noun', 'verb']],
    ['名词、动词', ['名词', '动词']],
    ['名词；动词', ['名词', '动词']],
    ['名词，动词', ['名词', '动词']],
    ['noun／verb', ['noun', 'verb']],
    ['noun/verb; adj', ['noun', 'verb', 'adj']],
  ])('%s is split', (raw, labels) => {
    expect(posLabels(raw)).toEqual(labels)
  })

  it('commas inside brackets are not split', () => {
    expect(posLabels('verb (transitive, intransitive)')).toEqual(['verb (transitive, intransitive)'])
    expect(posLabels('verb（及物，不及物）; noun')).toEqual(['verb（及物，不及物）', 'noun'])
    expect(posLabels('noun [C, U]')).toEqual(['noun [C, U]'])
  })

  it('blank parts and outer spaces are dropped', () => {
    expect(posLabels(' noun ;  ; verb ')).toEqual(['noun', 'verb'])
    expect(posLabels('/')).toEqual([])
    expect(posLabels('')).toEqual([])
  })

  it('repeats are shown once, ignoring case, keeping the first', () => {
    expect(posLabels('noun/noun')).toEqual(['noun'])
    expect(posLabels('Noun; noun, verb')).toEqual(['Noun', 'verb'])
  })

  it('a stray closing bracket does not stop later splitting', () => {
    expect(posLabels('noun); verb')).toEqual(['noun)', 'verb'])
  })

  it('a list is split item by item', () => {
    expect(posLabels(['noun; verb', 'adj'])).toEqual(['noun', 'verb', 'adj'])
  })

  it('items of a list that are not text are skipped, the rest kept', () => {
    expect(posLabels(['noun', 3, null, 'verb'])).toEqual(['noun', 'verb'])
  })

  it.each([[undefined], [null], [3], [{ primary: 'noun' }]])('%s gives no labels', (raw) => {
    expect(posLabels(raw)).toEqual([])
  })
})

describe('posColorKey (P1)', () => {
  it.each([
    ['noun', 'noun'],
    ['verb (slang)', 'verb'],
    ['Noun', 'noun'],
    ['adjective', 'adj'],
    ['adverb', 'adv'],
    ['n.', 'noun'],
    ['v.', 'verb'],
    ['phrase', 'phrase'],
    ['abbr', 'abbr'],
    ['名词', ''],
  ])('%s → %s', (label, key) => {
    expect(posColorKey(label)).toBe(key)
  })
})

/** Small seeded generator so every run checks the same cases. */
function rng(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}
const LABELS = ['noun', 'verb', 'adj', 'adv', 'phrase', 'verb (slang)', 'verb (transitive, intransitive)', '名词', '动词', 'n.', 'noun [C, U]']
const SEPARATORS = ['/', ';', ',', '|', '／', '；', '，', '、', ' / ', '; ', ' , ']

describe('posLabels (M10)', () => {
  const seeds = Array.from({ length: 300 }, (_, i) => i + 1)
  const pick = <T>(r: () => number, xs: T[]) => xs[Math.floor(r() * xs.length)]
  const distinct = (r: () => number) => {
    const n = 1 + Math.floor(r() * 4)
    const out: string[] = []
    while (out.length < n) {
      const l = pick(r, LABELS)
      if (!out.includes(l)) out.push(l)
    }
    return out
  }

  it('any mix of separators gives the same labels, in order', () => {
    for (const seed of seeds) {
      const r = rng(seed)
      const labels = distinct(r)
      const text = labels.reduce((acc, l, i) => (i === 0 ? l : acc + pick(r, SEPARATORS) + l), '')
      expect(posLabels(text), `seed ${seed}: ${text}`).toEqual(labels)
    }
  })

  it('splitting, joining with "/" and splitting again changes nothing', () => {
    for (const seed of seeds) {
      const r = rng(seed)
      const text = Array.from({ length: 1 + Math.floor(r() * 5) }, () => pick(r, LABELS) + pick(r, SEPARATORS)).join('')
      const once = posLabels(text)
      expect(posLabels(once.join('/')), `seed ${seed}: ${text}`).toEqual(once)
    }
  })

  it('labels are never blank, never padded, never repeated', () => {
    for (const seed of seeds) {
      const r = rng(seed)
      const text = Array.from({ length: 1 + Math.floor(r() * 6) }, () => (r() < 0.3 ? ' ' : pick(r, LABELS)) + pick(r, SEPARATORS)).join('')
      const labels = posLabels(text)
      for (const l of labels) expect(l).toBe(l.trim())
      expect(labels.every(Boolean)).toBe(true)
      expect(new Set(labels.map((l) => l.toLowerCase())).size).toBe(labels.length)
    }
  })
})
