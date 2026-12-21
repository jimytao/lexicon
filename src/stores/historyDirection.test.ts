/**
 * T1–T4 (lexicon-docs/13): the IN / OUT tag stored on each history entry.
 * Uses the real persist middleware over an in-memory localStorage.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => {
  const map = new Map<string, string>()
  const localStorage: Storage = {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)) },
    removeItem: (k: string) => { map.delete(k) },
    key: (i: number) => [...map.keys()][i] ?? null,
  }
  // zustand's persist reads window.localStorage; without it the store has no persist API.
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('window', { localStorage, innerWidth: 1280 })
  return map
})

import { useHistoryStore } from './historyStore'

const KEY = 'lexicon-history'
const history = () => useHistoryStore.getState()
const entry = (word: string) => history().words.find((e) => e.word === word)

async function reloadWith(words: unknown[]) {
  storage.set(KEY, JSON.stringify({ state: { words }, version: 0 }))
  await useHistoryStore.persist.rehydrate()
}

beforeEach(() => {
  history().clear()
})

describe('history entry direction tag', () => {
  it('T1 stores the direction a query was submitted with', () => {
    history().add('read this', null, 'lookup', 'in')
    history().add('say this', null, 'lookup', 'out')
    expect(entry('read this')?.direction).toBe('in')
    expect(entry('say this')?.direction).toBe('out')
  })

  it('T1 a repeated query takes the latest direction, stays one entry and moves to the front', () => {
    history().add('Draft', null, 'lookup', 'in')
    history().add('other', null, 'lookup', 'in')
    history().add(' draft ', null, 'lookup', 'out')
    expect(history().words.map((e) => [e.word, e.direction])).toEqual([['draft', 'out'], ['other', 'in']])
  })

  it('T1 also updates the direction when the same call records an AI track', () => {
    history().add('draft', 'full', 'lookup', 'in')
    history().add('draft', 'full', 'core', 'out')
    expect(entry('draft')).toEqual({ word: 'draft', lookupAiMode: 'full', coreAiMode: 'full', direction: 'out' })
  })

  it('T2 bumping or upgrading an entry keeps its direction', () => {
    history().add('draft', null, 'lookup', 'out')
    history().add('draft', null)
    expect(entry('draft')?.direction).toBe('out')
    history().add('draft', 'full', 'lookup')
    expect(entry('draft')?.direction).toBe('out')
    history().upgrade('draft', 'phrase', 'core', 'in')
    expect(entry('draft')?.direction).toBe('out')
    expect(entry('draft')?.coreAiMode).toBe('phrase')
    history().upgrade('draft', 'analyze', 'lookup', 'in')
    expect(entry('draft')?.direction).toBe('out')
    expect(entry('draft')?.lookupAiMode).toBe('analyze')
  })

  it('T2 an upgrade that has to create the entry records the direction in use', () => {
    history().upgrade('fresh', 'full', 'lookup', 'out')
    expect(entry('fresh')?.direction).toBe('out')
  })

  it('T3 survives a reload', async () => {
    history().add('read this', null, 'lookup', 'in')
    history().add('say this', 'phrase', 'lookup', 'out')
    const before = structuredClone(history().words)
    await reloadWith(JSON.parse(storage.get(KEY) ?? '{}').state.words)
    expect(history().words).toEqual(before)
    expect(entry('say this')?.direction).toBe('out')
  })

  it('T3 keeps older entries untagged instead of guessing, and drops invalid values', async () => {
    await reloadWith([
      'plain string',
      { word: 'v1', aiMode: 'full' },
      { word: 'v2', lookupAiMode: 'phrase', coreAiMode: null },
      { word: 'bad', lookupAiMode: null, coreAiMode: null, direction: 'sideways' },
      { word: 'route', lookupAiMode: null, coreAiMode: null, direction: 'irrelevant' },
      { word: 'good', lookupAiMode: null, coreAiMode: null, direction: 'in' },
    ])
    expect(history().words.map((e) => [e.word, e.direction])).toEqual([
      ['plain string', undefined],
      ['v1', undefined],
      ['v2', undefined],
      ['bad', undefined],
      ['route', undefined],
      ['good', 'in'],
    ])
    expect(entry('v1')?.lookupAiMode).toBe('full')
  })

  it('T4 keeps the newest 100 entries, each with its own direction', () => {
    for (let i = 0; i < 130; i++) history().add(`w${i}`, null, 'lookup', i % 3 === 0 ? 'out' : 'in')
    expect(history().words).toHaveLength(100)
    expect(history().words[0].word).toBe('w129')
    expect(history().words[99].word).toBe('w30')
    for (const e of history().words) {
      expect(e.direction, e.word).toBe(Number(e.word.slice(1)) % 3 === 0 ? 'out' : 'in')
    }
  })
})
