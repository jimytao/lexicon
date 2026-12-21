/**
 * H2/H3 (lexicon-docs/13 part 3): answers from the AI are tidied as they arrive,
 * so every screen gets plain text for the headword, part of speech and phonetic.
 * Drives the real AI layer with only `fetch` faked.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const map = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)) },
    removeItem: (k: string) => { map.delete(k) },
    key: (i: number) => [...map.keys()][i] ?? null,
  })
})

vi.mock('zustand/middleware', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand/middleware')>()
  return { ...actual, persist: (initializer: unknown) => initializer }
})

import { aiFullLookup, aiPhraseQuery } from './ai'
import { useSettingsStore } from '../stores/settingsStore'

let reply: Record<string, unknown> = {}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    choices: [{ message: { content: JSON.stringify(reply) }, finish_reason: 'stop' }],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } })))
  useSettingsStore.setState({
    aiProvider: 'custom',
    aiEndpoint: 'https://ai.example.test/v1',
    aiModel: 'lookup-test',
    aiModels: { custom: 'lookup-test' },
    aiApiKeys: { custom: 'test-key' },
    aiSpeedFirst: false,
    webSearchEnabled: false,
    enableProfileDiagnostic: false,
    mainDictionary: 'en-zh',
  })
})

const word = (r: Record<string, unknown>) => {
  reply = { meanings: [], examples: [], ...r }
  return aiFullLookup('dart', true, undefined, 'lookup', { webResults: '', learningRoute: 'in' })
}

describe('word answers (H2)', () => {
  it('(control) a complete answer comes back unchanged', async () => {
    const r = await word({ correctForm: 'dart', phonetic: '/dɑːt/', pos: 'noun/verb' })
    expect([r.correctForm, r.phonetic, r.pos]).toEqual(['dart', '/dɑːt/', 'noun/verb'])
  })

  it('a missing part of speech and phonetic become empty text', async () => {
    const r = await word({ correctForm: 'dart' })
    expect(r.pos).toBe('')
    expect(r.phonetic).toBe('')
  })

  it('null values become empty text', async () => {
    const r = await word({ correctForm: 'dart', phonetic: null, pos: null })
    expect([r.phonetic, r.pos]).toEqual(['', ''])
  })

  it('a part of speech given as a list is joined the usual way', async () => {
    const r = await word({ correctForm: 'dart', pos: ['noun', 'verb'] })
    expect(r.pos).toBe('noun/verb')
  })

  it('a headword given as a list becomes text', async () => {
    const r = await word({ correctForm: ['dart'], pos: 'noun' })
    expect(r.correctForm).toBe('dart')
  })

  it('a null headword is removed, so the page falls back to the query', async () => {
    const r = await word({ correctForm: null, pos: 'noun' })
    expect('correctForm' in r).toBe(false)
  })

  it('a headword sent as a number becomes text', async () => {
    const r = await word({ correctForm: 1984, pos: 'noun' })
    expect(r.correctForm).toBe('1984')
  })

  it('an answer wrapped in bracketed notes (the second parsing path) is tidied too', async () => {
    reply = { meanings: [], examples: [], correctForm: 'dart', pos: ['noun', 'verb'] }
    // callApi trims to [ … ] here, which does not parse, so aiFullLookup falls back to { … }.
    const wrapped = `[draft] ${JSON.stringify(reply)} [end]`
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({
      choices: [{ message: { content: wrapped }, finish_reason: 'stop' }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const r = await aiFullLookup('dart', true, undefined, 'lookup', { webResults: '', learningRoute: 'in' })
    expect([r.pos, r.phonetic]).toEqual(['noun/verb', ''])
  })

  it('an object where text belongs is dropped', async () => {
    const r = await word({ correctForm: 'dart', phonetic: { uk: '/dɑːt/' }, pos: { primary: 'noun' } })
    expect([r.phonetic, r.pos]).toEqual(['', ''])
  })
})

describe('sentence answers (H3)', () => {
  const SENTENCE = 'I want decline politely.'
  const phrase = (r: Record<string, unknown>) => {
    reply = { meaning: 'm', examples: [], ...r }
    return aiPhraseQuery(SENTENCE, true, undefined, 'lookup', { webResults: '', learningRoute: 'out' })
  }

  it('(control) a text correction is kept as is', async () => {
    const r = await phrase({ correctForm: 'I want to decline politely.' })
    expect(r.correctForm).toBe('I want to decline politely.')
  })

  it('a correction given as a list becomes text', async () => {
    const r = await phrase({ correctForm: ['I want to decline politely.'] })
    expect(r.correctForm).toBe('I want to decline politely.')
  })
})
