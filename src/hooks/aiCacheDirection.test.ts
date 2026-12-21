/**
 * C2/C3/C5, M6/M7 (lexicon-docs/13 part 2): the same text asked as IN and then as
 * OUT must reach the AI again, framed for OUT, and an IN request still running
 * must not be passed off as the OUT answer. Drives the real hook and AI layer
 * with only `fetch` faked.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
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

import { useAiLookup, resetAiSearchLane } from './useAiLookup'
import { useResultStore } from '../stores/resultStore'
import { useSearchStore } from '../stores/searchStore'
import { useSettingsStore } from '../stores/settingsStore'
import type { LearningRoute } from '../types'

const SENTENCE = 'I want to decline politely because I am busy.'
const WORD = 'zzword'

/** One entry per AI request that analyses the query (not the early preview). */
let asked: { body: string; release: () => void }[] = []
let hold = false

/** The early preview asks only for correctForm + senses; the two analysis halves ask for much more. */
function analysisBody(body: string) {
  return !/"senses": \[ \{ \\"senseIndex/.test(body) && !body.includes('\\"senses\\": [')
}

/** Analysis requests per lookup (Lookup half + Pure Core half). */
const PER_LOOKUP = 2

beforeEach(() => {
  asked = []
  hold = false
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const body = String(init?.body ?? '')
    const respond = () => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ correctForm: 'x', meaning: 'm', meanings: [], examples: [] }) }, finish_reason: 'stop' }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    if (!analysisBody(body)) return respond()
    let release = () => {}
    const gate = hold ? new Promise<void>((r) => { release = r }) : Promise.resolve()
    asked.push({ body, release: () => release() })
    const signal = init?.signal
    await Promise.race([gate, new Promise((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason ?? new DOMException('Aborted', 'AbortError'))))])
    return respond()
  }))
  resetAiSearchLane()
  useResultStore.getState().clearCache()
  useResultStore.getState().reset()
  useSearchStore.setState({ mode: 'ai', query: SENTENCE, learningDirection: 'in' })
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

let api: ReturnType<typeof useAiLookup>
function Probe() {
  api = useAiLookup()
  return null
}

const ask = (route: LearningRoute) => api.triggerCombinedPhraseQuery(SENTENCE, false, 'normal', route)
const askWord = (route: LearningRoute) => api.triggerCombinedLookup(WORD, false, 'normal', route)
const framing = (body: string) => /<(learner_original|external_material)>[^<]*decline politely/.exec(body)?.[1] ?? null

describe('a cached answer belongs to one direction', () => {
  it('C2 the same sentence as OUT after IN is asked again, framed as the learner’s own words', async () => {
    await ask('in')
    const first = asked.length
    expect(first).toBe(PER_LOOKUP)
    expect(asked.map((a) => framing(a.body))).toContain('external_material')

    await ask('out')
    const second = asked.slice(first)
    expect(second.length).toBe(first)
    expect(second.map((a) => framing(a.body))).toContain('learner_original')
    expect(second.map((a) => framing(a.body))).not.toContain('external_material')
  })

  it('C2 asking again in the same direction uses the cache', async () => {
    await ask('out')
    const n = asked.length
    await ask('out')
    expect(asked.length).toBe(n)
    expect(useResultStore.getState().phraseResult?.learningRoute).toBe('out')
  })

  it('C2 words follow the same rule', async () => {
    await askWord('in')
    const n = asked.length
    await askWord('in')
    expect(asked.length).toBe(n)
    await askWord('out')
    expect(asked.length).toBe(2 * n)
  })

  it('C2 input outside the learner languages is not asked again when the button changes', async () => {
    useSearchStore.setState({ learningDirection: 'in' })
    await api.triggerCombinedPhraseQuery('これは日本語の文章です', false, 'normal', 'irrelevant')
    const n = asked.length
    useSearchStore.setState({ learningDirection: 'out' })
    await api.triggerCombinedPhraseQuery('これは日本語の文章です', false, 'normal', 'irrelevant')
    expect(asked.length).toBe(n)
  })

  it('C5 every result records the direction it was made for', async () => {
    await ask('out')
    const cached = useResultStore.getState().getCachedCombinedPhrase(SENTENCE, 'normal')
    expect(cached?.lookup.learningRoute).toBe('out')
    expect(cached?.core.learningRoute).toBe('out')
    await askWord('in')
    expect(useResultStore.getState().aiFullResult?.learningRoute).toBe('in')
  })

  it('C3 an IN request still running is not handed to an OUT query', async () => {
    hold = true
    const running = ask('in')
    await vi.waitFor(() => expect(asked.length).toBe(PER_LOOKUP))
    const outRun = ask('out')
    await vi.waitFor(() => expect(asked.length).toBe(2 * PER_LOOKUP))
    expect(asked.slice(PER_LOOKUP).map((a) => framing(a.body))).toContain('learner_original')
    asked.forEach((a) => a.release())
    await Promise.all([running, outRun])
    const cached = useResultStore.getState().getCachedCombinedPhrase(SENTENCE, 'normal')
    expect(cached?.lookup.learningRoute).toBe('out')
    expect(useResultStore.getState().phraseResult?.learningRoute).toBe('out')
  })

  it('C3 the same direction still attaches to the running request', async () => {
    hold = true
    const running = ask('out')
    await vi.waitFor(() => expect(asked.length).toBe(PER_LOOKUP))
    const again = ask('out')
    await new Promise((r) => setTimeout(r, 50))
    expect(asked.length).toBe(PER_LOOKUP)
    asked.forEach((a) => a.release())
    await Promise.all([running, again])
  })
})

describe('metamorphic: requests follow direction changes, not repetitions', () => {
  function prng(seed: number) {
    let a = seed
    return () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  const sequence = (seed: number) => {
    const rand = prng(seed)
    return Array.from({ length: 3 + Math.floor(rand() * 8) }, (): LearningRoute => (rand() < 0.5 ? 'in' : 'out'))
  }
  async function requests(routes: LearningRoute[]) {
    useResultStore.getState().clearCache()
    useResultStore.getState().reset()
    asked = []
    for (const r of routes) await ask(r)
    return asked.length
  }

  it('M6/M7 request count = (direction changes + 1) x one lookup, unchanged by swapping IN and OUT', async () => {
    const one = await requests(['in'])
    expect(one).toBe(PER_LOOKUP)
    for (let seed = 1; seed <= 25; seed++) {
      const routes = sequence(seed)
      const changes = routes.filter((r, i) => i > 0 && r !== routes[i - 1]).length
      const plain = await requests(routes)
      expect(plain, `seed ${seed}: ${routes.join(',')}`).toBe((changes + 1) * one)
      const swapped = await requests(routes.map((r) => (r === 'in' ? 'out' : 'in')))
      expect(swapped, `seed ${seed}`).toBe(plain)
    }
  })
})
