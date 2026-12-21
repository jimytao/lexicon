/** C1 (lexicon-docs/13 part 2): a cached AI result only answers the direction it was made for. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const map = new Map<string, string>()
  const localStorage: Storage = {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
    key: (i) => [...map.keys()][i] ?? null,
  }
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('window', { localStorage })
})

import { useResultStore } from './resultStore'
import type { AiFullResult, LearningRoute, PhraseResult } from '../types'

const store = () => useResultStore.getState()
const full = (route?: LearningRoute): AiFullResult =>
  ({ correctForm: 'dart', phonetic: '', pos: '', meanings: [], examples: [], ...(route ? { learningRoute: route } : {}) }) as AiFullResult
const phrase = (route?: LearningRoute): PhraseResult =>
  ({ phrase: 'p', correctForm: 'p', meaning: 'm', examples: [], ...(route ? { learningRoute: route } : {}) }) as PhraseResult

beforeEach(() => {
  store().clearCache()
  store().reset()
})

describe('combined word cache', () => {
  it('answers the same direction and refuses the other one', () => {
    store().setCombinedResult('dart', { lookup: full('in'), core: full('in') })
    expect(store().getCachedCombined('dart', 'normal', 'in')).not.toBeNull()
    expect(store().getCachedCombined('dart', 'normal', 'out')).toBeNull()
    expect(store().getCachedCombined('dart', 'normal', 'irrelevant')).toBeNull()
  })

  it('a refused lookup leaves the entry in place for its own direction', () => {
    store().setCombinedResult('dart', { lookup: full('out'), core: full('out') }, 'bypass')
    expect(store().getCachedCombined('dart', 'bypass', 'in')).toBeNull()
    expect(store().getCachedCombined('dart', 'bypass', 'out')?.lookup.learningRoute).toBe('out')
  })

  it('refuses when either half was made for another direction', () => {
    store().setCombinedResult('dart', { lookup: full('in'), core: full('out') })
    expect(store().getCachedCombined('dart', 'normal', 'in')).toBeNull()
    expect(store().getCachedCombined('dart', 'normal', 'out')).toBeNull()
  })

  it('older results without a direction, and callers without one, still hit', () => {
    store().setCombinedResult('dart', { lookup: full(), core: full() })
    expect(store().getCachedCombined('dart', 'normal', 'out')).not.toBeNull()
    store().setCombinedResult('dart', { lookup: full('in'), core: full('in') })
    expect(store().getCachedCombined('dart')).not.toBeNull()
  })

  it('the rebuild from older per-half caches checks the direction too', () => {
    store().setAiFullResult('dart', full('in'), 'lookup')
    store().setAiFullResult('dart', full('in'), 'core')
    expect(store().getCachedCombined('dart', 'normal', 'in')).not.toBeNull()
    expect(store().getCachedCombined('dart', 'normal', 'out')).toBeNull()
    expect(store().getCachedAiFull('dart', 'lookup', 'in')).not.toBeNull()
    expect(store().getCachedAiFull('dart', 'lookup', 'out')).toBeNull()
    expect(store().getCachedAiFull('dart', 'lookup')).not.toBeNull()
  })
})

describe('combined phrase cache', () => {
  it('answers the same direction and refuses the other one', () => {
    store().setCombinedPhraseResult('p', { lookup: phrase('out'), core: phrase('out') })
    expect(store().getCachedCombinedPhrase('p', 'normal', 'out')).not.toBeNull()
    expect(store().getCachedCombinedPhrase('p', 'normal', 'in')).toBeNull()
  })

  it('older results without a direction still hit; per-half rebuild is checked', () => {
    store().setCombinedPhraseResult('p', { lookup: phrase(), core: phrase() })
    expect(store().getCachedCombinedPhrase('p', 'normal', 'in')).not.toBeNull()
    store().clearCache()
    store().setPhraseResult('q', phrase('in'), 'lookup')
    expect(store().getCachedCombinedPhrase('q', 'normal', 'in')).not.toBeNull()
    expect(store().getCachedCombinedPhrase('q', 'normal', 'out')).toBeNull()
  })
})
