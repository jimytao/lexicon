/**
 * ✨ must send a full AI search that does not contain, and does not change with,
 * the lexicon entry already on screen (Oxford senses, glosses, examples).
 *
 * Drives the same hook entry the sparkle button calls (`triggerForceAi`),
 * with a dictionary result loaded, and reads the real chat-completion body.
 */
import { createElement } from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const map = new Map<string, string>()
  const storage: Storage = {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, String(v)) },
    removeItem: (k) => { map.delete(k) },
    key: (i) => [...map.keys()][i] ?? null,
  }
  vi.stubGlobal('localStorage', storage)
})

vi.mock('zustand/middleware', async importOriginal => {
  const actual = await importOriginal<typeof import('zustand/middleware')>()
  return { ...actual, persist: (initializer: unknown) => initializer }
})

import { useAiLookup, resetAiSearchLane } from './useAiLookup'
import { useResultStore } from '../stores/resultStore'
import { useSearchStore } from '../stores/searchStore'
import { useSettingsStore } from '../stores/settingsStore'
import type { WordResult } from '../types'

const SENSE_A = '@@OXFORD_DART_SENSE_ALPHA@@'
const SENSE_B = '@@OXFORD_DART_SENSE_BETA@@'
const EN_A = '@@OXFORD_DART_EN_ALPHA@@'
const EN_B = '@@OXFORD_DART_EN_BETA@@'

/** Instructions that exist only to make the model follow a supplied sense list. */
const ANCHOR_INSTRUCTIONS = [
  'Use EXACTLY these senses',
  'These senses were fixed for the same query',
  'RESOLVED TARGET',
]

function dictionaryEntry(zh: string, en: string): WordResult {
  return {
    word: 'dart',
    phonetic: `@@PHONETIC_${zh}@@`,
    pos: `@@POS_${zh}@@`,
    meanings: [{ zh, en, pos: `@@SPOS_${zh}@@` }],
    examples: [{ en: `@@EX_${zh}@@`, zh: `@@EXZH_${zh}@@` }],
  }
}

function dictionaryMarkers(zh: string, en: string): string[] {
  return [zh, en, `@@PHONETIC_${zh}@@`, `@@POS_${zh}@@`, `@@SPOS_${zh}@@`, `@@EX_${zh}@@`, `@@EXZH_${zh}@@`]
}

type FetchMock = ReturnType<typeof installFetch>

function installFetch(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async () => new Response(
    JSON.stringify({ choices: [{ message: { content: '{"meanings":[],"examples":[]}' } }] }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  ))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function requestBodies(fetchMock: FetchMock): string[] {
  return fetchMock.mock.calls.map(call => String((call[1] as RequestInit | undefined)?.body ?? ''))
}

function leaks(text: string, markers: string[]): string[] {
  return [...markers, ...ANCHOR_INSTRUCTIONS].filter(needle => text.includes(needle))
}

function excerpt(text: string, needle: string): string {
  const at = text.indexOf(needle)
  if (at < 0) return ''
  return text.slice(Math.max(0, at - 60), at + needle.length + 60).replace(/\s+/g, ' ')
}

let api: ReturnType<typeof useAiLookup>
function Probe() {
  api = useAiLookup()
  return null
}

beforeEach(() => {
  resetAiSearchLane()
  useResultStore.getState().clearCache()
  useResultStore.getState().reset()
  useSearchStore.setState({ mode: 'ai', query: 'dart', learningDirection: 'in' })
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
  renderToStaticMarkup(createElement(Probe))
  api.cancelAi()
})

describe('force-AI request ignores the lexicon entry already on screen', () => {
  it('a normal lookup still sends the loaded senses (so this setup can see a leak)', async () => {
    useResultStore.getState().setWordResult(dictionaryEntry(SENSE_A, EN_A))
    const fetchMock = installFetch()
    await api.triggerCombinedLookup('dart', true, 'normal', 'in')
    const text = requestBodies(fetchMock).join('\n')
    expect(text).toContain(SENSE_A)
    expect(text).toContain('Use EXACTLY these senses')
  })

  it('✨ with a dictionary result loaded does not send that dictionary', async () => {
    useResultStore.getState().setWordResult(dictionaryEntry(SENSE_A, EN_A))
    const fetchMock = installFetch()
    await api.triggerForceAi('dart', 'in')
    const text = requestBodies(fetchMock).join('\n')
    const found = leaks(text, dictionaryMarkers(SENSE_A, EN_A))
    const detail = found.map(needle => excerpt(text, needle)).filter(Boolean).join('\n')
    expect(found, `force-AI request included dictionary material:\n${detail}`).toEqual([])
    expect(requestBodies(fetchMock).length).toBeGreaterThan(0)
  })

  it('Try Again on that force-AI search also sends no dictionary content', async () => {
    useResultStore.getState().setWordResult(dictionaryEntry(SENSE_A, EN_A))
    const fetchMock = installFetch()
    await api.triggerForceAi('dart', 'in')
    fetchMock.mockClear()
    // Same choice App.handleRetry makes for an ai-full page.
    await api.triggerCombinedLookup('dart', true, api.searchLaneTag('dart'), 'in')
    const text = requestBodies(fetchMock).join('\n')
    const found = leaks(text, dictionaryMarkers(SENSE_A, EN_A))
    expect(found, `Try Again request included dictionary material: ${found.join(', ')}`).toEqual([])
  })

  it('changing only the dictionary text does not change the force-AI request', async () => {
    const fetchMock = installFetch()
    useResultStore.getState().setWordResult(dictionaryEntry(SENSE_A, EN_A))
    await api.triggerForceAi('dart', 'in')
    const first = requestBodies(fetchMock)
    fetchMock.mockClear()
    useResultStore.getState().setWordResult(dictionaryEntry(SENSE_B, EN_B))
    await api.triggerForceAi('dart', 'in')
    const second = requestBodies(fetchMock)
    expect(second).toEqual(first)
    expect(leaks(second.join('\n'), [...dictionaryMarkers(SENSE_A, EN_A), ...dictionaryMarkers(SENSE_B, EN_B)])).toEqual([])
  })

  it('force-AI on a phrase does not send a dictionary entry left on screen', async () => {
    useResultStore.getState().setWordResult(dictionaryEntry(SENSE_A, EN_A))
    const fetchMock = installFetch()
    await api.triggerForceAi('break the ice', 'in')
    const text = requestBodies(fetchMock).join('\n')
    expect(leaks(text, dictionaryMarkers(SENSE_A, EN_A))).toEqual([])
    expect(requestBodies(fetchMock).length).toBeGreaterThan(0)
  })

  it('a loaded dictionary does not change the force-AI request compared with a fresh page', async () => {
    const fetchMock = installFetch()
    useResultStore.getState().setWordResult(null)
    await api.triggerForceAi('dart', 'in')
    const fresh = requestBodies(fetchMock)
    fetchMock.mockClear()
    useResultStore.getState().setWordResult(dictionaryEntry(SENSE_A, EN_A))
    await api.triggerForceAi('dart', 'in')
    const loaded = requestBodies(fetchMock)
    expect(loaded).toEqual(fresh)
    expect(leaks(loaded.join('\n'), dictionaryMarkers(SENSE_A, EN_A))).toEqual([])
  })
})

describe('the sparkle button, Try Again, and tab flip stay on that lane', () => {
  const app = readFileSync(join(__dirname, '../App.tsx'), 'utf8')

  it('✨ calls triggerForceAi and does not start a normal combined lookup', () => {
    const force = app.slice(app.indexOf('async function handleForceAi'), app.indexOf('// Virtual keyboard'))
    expect(force).toContain('triggerForceAi(')
    expect(force).not.toContain('triggerCombinedLookup')
    expect(force).not.toContain('triggerCombinedPhraseQuery')
    expect(force).not.toContain("'normal'")
  })

  it('Try Again on the full-AI page reuses the lane instead of hard-coding normal', () => {
    const retry = app.slice(app.indexOf('function handleRetry'), app.indexOf('async function handleForceAi'))
    const aiFull = retry.slice(retry.indexOf("searchSource === 'ai-full'"))
    expect(aiFull).toContain('searchLaneTag(query)')
    expect(aiFull).not.toContain("'normal'")
    const phrase = retry.slice(retry.indexOf("searchSource === 'phrase'"), retry.indexOf("searchSource === 'ai-full'"))
    expect(phrase).toContain('searchLaneTag(query)')
    expect(phrase).not.toContain("'normal'")
  })

  it('flipping Lookup / Core on an ai-full page stays on the current lane', () => {
    const mode = app.slice(app.indexOf('function handleModeChange'), app.indexOf('function scrollToTop'))
    const continued = mode.slice(mode.indexOf('OOD / phrase / ai-full'))
    expect(continued).toContain('searchLaneTag(target)')
    expect(continued).not.toContain("'normal'")
  })
})
