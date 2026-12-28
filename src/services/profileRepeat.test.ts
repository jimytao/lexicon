/** Asking about the same phrase again right away (✨, Try Again) is one piece of evidence, not two. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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

import { useSettingsStore } from '../stores/settingsStore'
import {
  clearPendingEvents, getPendingEvents, getUnprocessedCount, recordAiChatEvent, recordLookupEvent,
  recordSentenceCorrectionEvent, removeEventsByIds, resetProfile,
} from './profile'

const events = () => getPendingEvents().map((e) => [e.type, e.wordOrContext, e.learningDirection])
const answered = (text: string, corrected: string, route: 'in' | 'out') => recordSentenceCorrectionEvent(text, corrected, undefined, route)

beforeEach(() => {
  vi.useFakeTimers()
  resetProfile()
  // No key: nothing is sent, so pending events stay to be counted.
  useSettingsStore.setState({ enableProfileDiagnostic: true, mainDictionary: 'en-zh', aiProvider: 'custom', aiApiKeys: {}, aiEndpoint: '' })
})
afterEach(() => { vi.useRealTimers() })

describe('the same phrase again', () => {
  it('a dictionary phrase, then ✨, counts once', () => {
    recordLookupEvent('give up', undefined, 'in')
    answered(' Give up ', 'give up', 'in')
    expect(events()).toEqual([['lookup', 'give up', 'in']])
    expect(getUnprocessedCount()).toBe(1)
  })

  it('a phrase the dictionary does not have, a sentence and native text too', () => {
    for (const [text, fixed, route] of [['decline politely', 'decline politely', 'in'], ['I go there yesterday.', 'I went there yesterday.', 'out'], ['我想礼貌地拒绝他，因为我很忙。', 'x', 'out']] as const) {
      answered(text, fixed, route)
      answered(text, fixed, route)
    }
    expect(events().map(([, text]) => text)).toEqual(['decline politely', 'I go there yesterday.', '我想礼貌地拒绝他，因为我很忙。'])
  })

  it('a correction replaces what says less, and is not replaced by it', () => {
    recordLookupEvent('make a homework', undefined, 'out')
    answered('make a homework', 'make a homework', 'out')
    expect(events()).toEqual([['production', 'make a homework', 'out']])
    expect(getUnprocessedCount()).toBe(0)
    answered('make a homework', 'do homework', 'out')
    expect(events()).toEqual([['sentence', 'make a homework', 'out']])
    answered('make a homework', 'make a homework', 'out')
    recordLookupEvent('make a homework', undefined, 'out')
    expect(events()).toEqual([['sentence', 'make a homework', 'out']])
    expect(getUnprocessedCount()).toBe(0)
  })

  it('replacing one only takes back a lookup that is still waiting', () => {
    recordLookupEvent('dart', undefined, 'in')
    answered('make a homework', 'make a homework', 'out')
    answered('make a homework', 'do homework', 'out')
    expect(getUnprocessedCount()).toBe(1)
    recordLookupEvent('give up', undefined, 'out')
    removeEventsByIds(getPendingEvents().map((e) => e.id))
    answered('give up', 'to give up', 'out')
    expect(events()).toEqual([['sentence', 'give up', 'out']])
    expect(getUnprocessedCount()).toBe(2)
  })

  it('stays one when the first was already analysed in between', () => {
    recordLookupEvent('give up', undefined, 'in')
    removeEventsByIds(getPendingEvents().map((e) => e.id))
    answered('give up', 'give up', 'in')
    expect(events()).toEqual([])
  })
})

describe('what still counts', () => {
  it('the other direction, another learner language, and later on', () => {
    recordLookupEvent('give up', undefined, 'in')
    recordLookupEvent('give up', undefined, 'out')
    useSettingsStore.setState({ mainDictionary: 'en-vi' })
    recordLookupEvent('give up', undefined, 'in')
    expect(events()).toHaveLength(3)
    vi.advanceTimersByTime(9 * 60_000)
    recordLookupEvent('give up', undefined, 'in')
    expect(events()).toHaveLength(3)
    vi.advanceTimersByTime(60_000)
    recordLookupEvent('give up', undefined, 'in')
    expect(events()).toHaveLength(4)
  })

  it('single words, follow-up questions, and anything after a reset', () => {
    recordLookupEvent('give', undefined, 'in')
    recordLookupEvent('give', undefined, 'in')
    recordLookupEvent('give up', undefined, 'in')
    recordAiChatEvent('give up', 'why?', 'because', 'lookup', 'in')
    recordAiChatEvent('give up', 'why?', 'because', 'lookup', 'in')
    expect(events()).toHaveLength(5)
    clearPendingEvents()
    recordLookupEvent('give up', undefined, 'in')
    expect(events()).toEqual([['lookup', 'give up', 'in']])
  })
})
