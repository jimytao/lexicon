/**
 * T5–T9 (lexicon-docs/13): IN / OUT is recorded on submit and replayed from history.
 *
 * Renders the real App once on the server, captures the handlers it passes to the
 * search bar and the mode tabs, then calls them. Stores, useSearch, routing and the
 * handlers are real; only views, the dictionary and the AI request layer are fakes.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LearningDirection, Mode, WordResult } from './types'

const h = vi.hoisted(() => {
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
  return {
    bar: {} as {
      onWordSelect: (w: string) => Promise<void>
      onHistorySelect: (w: string) => Promise<void>
      onForceAi: (w: string) => Promise<void>
    },
    tabs: {} as { onModeChange: (m: string) => void },
    word: vi.fn(),
    phrase: vi.fn(),
    force: vi.fn(),
    lookup: vi.fn(),
  }
})

vi.mock('./components/SearchBar', () => ({ SearchBar: (p: typeof h.bar) => { h.bar = p; return null } }))
vi.mock('./components/SearchBar/SegmentedControl', () => ({
  SegmentedControl: (p: typeof h.tabs) => { h.tabs = p; return null },
}))
vi.mock('./components/ResultView', () => ({ ResultView: () => null }))
vi.mock('./components/ResultView/AiFullView', () => ({ AiFullView: () => null }))
vi.mock('./components/ResultView/PhraseView', () => ({ PhraseView: () => null }))
vi.mock('./components/ResultView/CoreCognitiveView', () => ({ CoreCognitiveView: () => null }))
vi.mock('./components/Settings/SettingsView', () => ({ SettingsView: () => null }))
vi.mock('./components/Settings/UpdateModal', () => ({ UpdateModal: () => null }))
vi.mock('./components/ImageTranslate', () => ({ ImageTranslateView: () => null }))
vi.mock('./services/camera', () => ({ cleanCameraCacheDir: vi.fn() }))
vi.mock('./services/db', () => ({
  db: { lookup: h.lookup, getRelatedPhrases: async () => [], suggest: async () => [] },
  warmupDictionary: async () => {},
}))
vi.mock('./hooks/useAiLookup', () => ({
  useAiLookup: () => ({
    triggerCombinedLookup: h.word,
    triggerCombinedPhraseQuery: h.phrase,
    triggerForceAi: h.force,
    rememberSearchLane: () => {},
    searchLaneTag: () => 'normal',
    cancelAi: () => {},
  }),
}))

import { App } from './App'
import { useHistoryStore } from './stores/historyStore'
import { useResultStore } from './stores/resultStore'
import { useSearchStore } from './stores/searchStore'
import { useSettingsStore } from './stores/settingsStore'

const search = () => useSearchStore.getState()
const button = () => search().learningDirection
const press = (d: LearningDirection) => search().setLearningDirection(d)
const type = (text: string) => search().setQuery(text)
const tags = () => Object.fromEntries(useHistoryStore.getState().words.map((e) => [e.word, e.direction]))

const submit = (w: string) => h.bar.onWordSelect(w)
/** Same order as SearchBar.handleHistoryItemSelect: fill the box, then open the entry. */
const openHistory = (w: string) => { type(w); return h.bar.onHistorySelect(w) }
const forceAi = (w: string) => h.bar.onForceAi(w)
const tab = (m: Mode) => h.tabs.onModeChange(m)

/** Route (4th argument) of the latest phrase request, i.e. what the AI is told. */
const lastPhraseCall = () => {
  const call = h.phrase.mock.calls.at(-1)
  return call && { query: call[0], route: call[3] }
}

const MINE = 'i want to decline politely.'
const READ = 'the committee tabled the motion.'
const NEXT = 'she went back to the old house.'

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useHistoryStore.getState().clear()
  useResultStore.getState().clearCache()
  useResultStore.getState().reset()
  useSettingsStore.setState({ historyEnabled: true, enableProfileDiagnostic: false, mainDictionary: 'en-zh' })
  search().clear()
  search().setMode('instant')
  press('in')
  for (const f of [h.word, h.phrase, h.force, h.lookup]) f.mockReset()
  h.lookup.mockResolvedValue(null)
  renderToStaticMarkup(createElement(App))
})

describe('harness check: behaviour that predates the tag', () => {
  it('sends a submitted query with the button direction and lists it in history', async () => {
    press('out')
    await submit(MINE)
    expect(lastPhraseCall()).toEqual({ query: MINE, route: 'out' })
    expect(useHistoryStore.getState().words.map((e) => e.word)).toEqual([MINE])
  })

  it('opening history moves the entry to the front without duplicating it', async () => {
    await submit(MINE)
    await submit(READ)
    await openHistory(MINE)
    expect(useHistoryStore.getState().words.map((e) => e.word)).toEqual([MINE, READ])
  })

  it('pressing the button is not undone by typing', () => {
    press('out')
    type('anything')
    expect(button()).toBe('out')
  })
})

describe('submitting records the direction on the button', () => {
  it('T8 for a sentence, a word missing from the dictionary, and a dictionary word', async () => {
    press('out')
    await submit(MINE)
    press('in')
    await submit('zzword')
    h.lookup.mockResolvedValue({ word: 'dart', meanings: [], examples: [] } as unknown as WordResult)
    press('out')
    await submit('dart')
    expect(tags()).toEqual({ [MINE]: 'out', zzword: 'in', dart: 'out' })
  })

  it('T8 for ✨ force-AI', async () => {
    press('out')
    await forceAi(MINE)
    expect(tags()).toEqual({ [MINE]: 'out' })
    expect(h.force).toHaveBeenLastCalledWith(MINE, 'out')
  })

  it('T8 searching the same text again moves the tag to the newer direction', async () => {
    await submit(MINE)
    press('out')
    await submit(MINE)
    expect(tags()).toEqual({ [MINE]: 'out' })
  })

  it('T8 is frozen at submit: switching while the dictionary is loading changes nothing', async () => {
    let finish: (r: null) => void = () => {}
    h.lookup.mockReturnValue(new Promise((resolve) => { finish = resolve }))
    press('out')
    const pending = submit('zzword')
    await Promise.resolve()
    press('in')
    finish(null)
    await pending
    expect(tags()).toEqual({ zzword: 'out' })
    expect(h.word.mock.calls.at(-1)?.[3]).toBe('out')
    expect(button()).toBe('in')
  })
})

describe('opening history replays the direction used then', () => {
  beforeEach(async () => {
    press('out')
    await submit(MINE)
    press('in')
    await submit(READ)
    h.phrase.mockClear()
  })

  it('T5/T9 the button and the AI request both use the stored tag', async () => {
    await openHistory(MINE)
    expect(button()).toBe('out')
    expect(lastPhraseCall()).toEqual({ query: MINE, route: 'out' })
    await openHistory(READ)
    expect(button()).toBe('in')
    expect(lastPhraseCall()).toEqual({ query: READ, route: 'in' })
  })

  it('T5 an entry without a tag uses the user’s own choice and stays untagged', async () => {
    useHistoryStore.setState({ words: [...useHistoryStore.getState().words, { word: NEXT, lookupAiMode: 'phrase', coreAiMode: null }] })
    await openHistory(MINE)
    await openHistory(NEXT)
    expect(button()).toBe('in')
    expect(lastPhraseCall()).toEqual({ query: NEXT, route: 'in' })
    expect(tags()[NEXT]).toBeUndefined()

    // Straight from a replayed entry, without the search box changing in between.
    await openHistory(MINE)
    await h.bar.onHistorySelect(NEXT)
    expect(button()).toBe('in')
    expect(lastPhraseCall()).toEqual({ query: NEXT, route: 'in' })

    press('out')
    await openHistory(READ)
    await openHistory(NEXT)
    expect(button()).toBe('out')
    expect(lastPhraseCall()).toEqual({ query: NEXT, route: 'out' })
  })

  it('T9 the route also reaches the result views (insight bubble, follow-up chat)', () => {
    // The server render cannot re-render after a click, so this one checks the wiring.
    const app = readFileSync(join(__dirname, 'App.tsx'), 'utf8')
    const begin = app.slice(app.indexOf('function beginSearchRoute'), app.indexOf('// Appearance: class-based'))
    expect(begin).toContain('setActiveSearch({ word, route: learningRoute })')
    expect(app.match(/setActiveSearch\(/g)).toHaveLength(1)
    // …and is corrected, with a re-render, once the AI has told the language.
    expect(app).toMatch(/ {2}useInputLanguageStore\(\)\s+const activeLearningRoute = settledRoute\(activeSearch\.word, activeSearch\.route,/)
    expect(app.match(/learningRoute=\{activeLearningRoute\}/g)).toHaveLength(4)
  })

  it('T6 typing something else gives the button back', async () => {
    await openHistory(MINE)
    expect(button()).toBe('out')
    type('s')
    expect(button()).toBe('in')
  })

  it('T6 clearing the box gives the button back', async () => {
    await openHistory(MINE)
    expect(button()).toBe('out')
    type('')
    expect(button()).toBe('in')
    await openHistory(MINE)
    expect(button()).toBe('out')
    search().clear()
    expect(button()).toBe('in')
  })

  it('T6 looking up another word directly (result link, page selection) uses the user’s choice', async () => {
    await openHistory(MINE)
    await submit(NEXT)
    expect(button()).toBe('in')
    expect(lastPhraseCall()).toEqual({ query: NEXT, route: 'in' })
    expect(tags()[NEXT]).toBe('in')
    await openHistory(MINE)
    await forceAi('brand new words here')
    expect(h.force).toHaveBeenLastCalledWith('brand new words here', 'in')
    expect(tags()['brand new words here']).toBe('in')
  })

  it('T6 the same text in other casing or spacing is still the same entry', async () => {
    await openHistory(MINE)
    type(`  ${MINE.toUpperCase()} `)
    expect(button()).toBe('out')
    await submit(`${MINE} `)
    expect(tags()[MINE]).toBe('out')
    expect(lastPhraseCall()?.route).toBe('out')
  })

  it('T7 after several entries the original choice comes back', async () => {
    press('out')
    await openHistory(READ)
    await openHistory(MINE)
    await h.bar.onHistorySelect(READ)
    expect(button()).toBe('in')
    type('x')
    expect(button()).toBe('out')
  })

  it('T7 pressing the button while reading becomes the new choice and leaves the tag alone', async () => {
    await openHistory(READ)
    press('out')
    expect(tags()[READ]).toBe('in')
    type('x')
    expect(button()).toBe('out')
    await openHistory(READ)
    expect(button()).toBe('in')
    expect(tags()).toEqual({ [MINE]: 'out', [READ]: 'in' })
  })

  it('T7 searching the opened entry again after switching updates its tag', async () => {
    await openHistory(MINE)
    press('in')
    await submit(MINE)
    expect(tags()[MINE]).toBe('in')
    expect(lastPhraseCall()?.route).toBe('in')
  })
})

describe('mode tabs', () => {
  beforeEach(async () => {
    press('out')
    await submit(MINE)
    press('in')
    h.phrase.mockClear()
  })

  it('T9 switching tabs on an opened entry keeps its direction even after the button moves', async () => {
    await openHistory(MINE)
    press('in')
    h.phrase.mockClear()
    tab('core')
    expect(lastPhraseCall()).toEqual({ query: MINE, route: 'out' })
    expect(tags()[MINE]).toBe('out')
  })

  it('T9 a tab click on text that was never submitted uses the button, not the previous query', async () => {
    await openHistory(MINE)
    type(NEXT)
    h.phrase.mockClear()
    tab('core')
    expect(lastPhraseCall()).toEqual({ query: NEXT, route: 'in' })
    expect(tags()[NEXT]).toBe('in')
  })

  it('T9 a tab click before any search uses the button', () => {
    renderToStaticMarkup(createElement(App))
    press('out')
    type(NEXT)
    h.phrase.mockClear()
    tab('ai')
    tab('core')
    expect(lastPhraseCall()).toEqual({ query: NEXT, route: 'out' })
    expect(tags()[NEXT]).toBe('out')
  })
})

/**
 * Metamorphic relations over random sessions. None of them needs to know the right
 * answer for a given session, only how two related sessions must compare.
 */
describe('metamorphic relations over random sessions', () => {
  type Op =
    | { kind: 'submit' | 'open' | 'force' | 'type'; text: string }
    | { kind: 'press'; to: LearningDirection }
    | { kind: 'tab'; to: Mode }

  const POOL = [MINE, READ, NEXT, 'zzword', 'break the ice', 'a third sentence of mine.']
  const FRESH = 'a sentence nobody looked up yet.'
  const SESSIONS = 60
  const flip = (d: LearningDirection): LearningDirection => (d === 'in' ? 'out' : 'in')

  function prng(seed: number) {
    let a = seed
    return () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }

  function session(seed: number, length = 24): Op[] {
    const rand = prng(seed)
    const pick = <T,>(items: readonly T[]) => items[Math.floor(rand() * items.length)]
    return Array.from({ length }, (): Op => {
      const roll = rand()
      if (roll < 0.3) return { kind: 'submit', text: pick(POOL) }
      if (roll < 0.55) return { kind: 'open', text: pick(POOL) }
      if (roll < 0.78) return { kind: 'press', to: pick(['in', 'out'] as const) }
      if (roll < 0.86) return { kind: 'force', text: pick(POOL) }
      if (roll < 0.94) return { kind: 'type', text: pick([...POOL, '', 'half typ']) }
      return { kind: 'tab', to: pick(['instant', 'ai', 'core'] as const) }
    })
  }

  function start(direction: LearningDirection) {
    useHistoryStore.getState().clear()
    useResultStore.getState().reset()
    search().clear()
    search().setMode('instant')
    press(direction)
    for (const f of [h.word, h.phrase, h.force]) f.mockClear()
    renderToStaticMarkup(createElement(App))
  }

  async function play(ops: Op[]) {
    for (const op of ops) {
      if (op.kind === 'press') press(op.to)
      else if (op.kind === 'tab') tab(op.to)
      else if (op.kind === 'type') type(op.text)
      else if (op.kind === 'submit') await submit(op.text)
      else if (op.kind === 'force') await forceAi(op.text)
      // The list only offers entries it holds.
      else if (op.text.trim().toLowerCase() in tags()) await openHistory(op.text)
    }
  }

  /** Every direction the AI layer was given, in order. */
  const routes = () => [
    ...h.word.mock.calls.map((c) => c[3]),
    ...h.phrase.mock.calls.map((c) => c[3]),
    ...h.force.mock.calls.map((c) => c[1]),
  ]
  const observe = () => ({ tags: tags(), button: button(), routes: routes() })

  async function result(direction: LearningDirection, ops: Op[]) {
    start(direction)
    await play(ops)
    return observe()
  }

  const seeds = Array.from({ length: SESSIONS }, (_, i) => i + 1)

  it('the generated sessions are varied enough to mean something', async () => {
    let mixed = 0
    let replaying = 0
    for (const seed of seeds) {
      const { tags: t } = await result('in', session(seed))
      if (new Set(Object.values(t)).size === 2) mixed++
      if (search().historyReplay) replaying++
    }
    expect(mixed).toBeGreaterThan(SESSIONS / 2)
    expect(replaying).toBeGreaterThan(5)
  })

  it('M1 browsing history never changes any tag', async () => {
    for (const seed of seeds) {
      await result('in', session(seed))
      const before = tags()
      await play(POOL.map((text) => ({ kind: 'open', text })))
      expect(tags(), `seed ${seed}`).toEqual(before)
    }
  })

  it('M2 browsing any number of entries does not affect the next new lookup', async () => {
    for (const seed of seeds) {
      const browse: Op[] = session(seed + 1000).filter((op) => op.kind === 'open')
      const lookup: Op = { kind: 'submit', text: FRESH }
      const plain = await result('out', [...session(seed), lookup])
      const browsed = await result('out', [...session(seed), ...browse, lookup])
      expect(browsed.button, `seed ${seed}`).toBe(plain.button)
      expect(browsed.tags, `seed ${seed}`).toEqual(plain.tags)
      expect(browsed.tags[FRESH]).toBe(browsed.button)
    }
  })

  it('M3 swapping every IN and OUT swaps every outcome', async () => {
    for (const seed of seeds) {
      const ops = session(seed)
      const swapped = ops.map((op): Op => (op.kind === 'press' ? { ...op, to: flip(op.to) } : op))
      const a = await result('in', ops)
      const b = await result('out', swapped)
      expect(b, `seed ${seed}`).toEqual({
        tags: Object.fromEntries(Object.entries(a.tags).map(([w, d]) => [w, d && flip(d)])),
        button: flip(a.button),
        routes: a.routes.map((r) => flip(r)),
      })
    }
  })

  it('M4 a reload in the middle changes nothing that history decides', async () => {
    for (const seed of seeds) {
      const [head, tail] = [session(seed), session(seed + 500)]
      const straight = await result('in', [...head, ...tail])
      start('in')
      await play(head)
      await useHistoryStore.persist.rehydrate()
      await play(tail)
      expect(observe(), `seed ${seed}`).toEqual(straight)
    }
  })

  it('M8 switching history off changes only the history, never what the AI is told', async () => {
    const seeded = [{ word: 'zzword', lookupAiMode: null, coreAiMode: null, direction: 'out' as const }]
    for (const seed of seeds) {
      // The list is hidden while history is off, so these sessions never open an entry.
      const ops = session(seed).filter((op) => op.kind !== 'open')
      useSettingsStore.setState({ historyEnabled: true })
      const on = await result('in', ops)
      useSettingsStore.setState({ historyEnabled: false })
      start('in')
      useHistoryStore.setState({ words: structuredClone(seeded) })
      await play(ops)
      expect(routes(), `seed ${seed}`).toEqual(on.routes)
      expect(button(), `seed ${seed}`).toBe(on.button)
      expect(useHistoryStore.getState().words, `seed ${seed}`).toEqual(seeded)
    }
    useSettingsStore.setState({ historyEnabled: true })
  })

  it('M5 casing and surrounding spaces do not change the outcome', async () => {
    for (const seed of seeds) {
      const ops = session(seed)
      const noisy = ops.map((op): Op => ('text' in op && op.text ? { ...op, text: ` ${op.text.toUpperCase()}  ` } : op))
      expect(await result('in', noisy), `seed ${seed}`).toEqual(await result('in', ops))
    }
  })
})

describe('history switched off (part 2, U1/U2)', () => {
  const session = async () => {
    press('out')
    await submit(MINE)
    h.lookup.mockResolvedValueOnce({ word: 'dart', meanings: [], examples: [] } as unknown as WordResult)
    search().setMode('ai')
    await submit('dart')
    await forceAi(READ)
    type(NEXT)
    tab('core')
    await submit('zzword')
  }

  it('U1 nothing is written, and existing entries stay exactly as they were', async () => {
    const before = [{ word: 'zzword', lookupAiMode: null, coreAiMode: null, direction: 'in' as const }]
    useHistoryStore.setState({ words: structuredClone(before) })
    useSettingsStore.setState({ historyEnabled: false })
    renderToStaticMarkup(createElement(App))
    await session()
    expect(useHistoryStore.getState().words).toEqual(before)
  })

  it('U2 with history on, the same session is recorded (control)', async () => {
    await session()
    expect(Object.keys(tags()).sort()).toEqual(['dart', MINE, NEXT, READ, 'zzword'].sort())
  })
})

describe('the page reads only answers made for this direction (part 2, C4)', () => {
  const stamped = (route?: 'in' | 'out') => ({
    phrase: MINE, correctForm: MINE, meaning: 'cached', examples: [], ...(route ? { learningRoute: route } : {}),
  })
  const seed = (route?: 'in' | 'out') => {
    useResultStore.getState().setCombinedPhraseResult(MINE, { lookup: stamped(route), core: stamped(route) } as never)
    useResultStore.getState().reset()
  }

  it('C4 an answer made for IN is not shown for an OUT lookup; it is asked again', async () => {
    seed('in')
    press('out')
    await submit(MINE)
    expect(lastPhraseCall()).toEqual({ query: MINE, route: 'out' })
  })

  it('C4 the same direction, and older answers without one, are shown from the cache', async () => {
    seed('out')
    press('out')
    await submit(MINE)
    expect(h.phrase).not.toHaveBeenCalled()
    expect(useResultStore.getState().phraseResult?.meaning).toBe('cached')
    seed()
    await submit(MINE)
    expect(h.phrase).not.toHaveBeenCalled()
  })

  it('C4 opening history with an answer for the other direction asks again', async () => {
    press('out')
    await submit(MINE)
    seed('in')
    h.phrase.mockClear()
    press('in')
    await openHistory(MINE)
    expect(lastPhraseCall()).toEqual({ query: MINE, route: 'out' })
  })

  it('C4 a ✨ entry asked again for the other direction stays a ✨ (bypass) search', async () => {
    press('out')
    await forceAi(MINE)
    useResultStore.getState().clearCache()
    useResultStore.getState().setCombinedPhraseResult(MINE, { lookup: stamped('in'), core: stamped('in') } as never, 'bypass')
    useResultStore.getState().reset()
    h.phrase.mockClear()
    await openHistory(MINE)
    expect(h.phrase.mock.calls.at(-1)?.slice(0, 4)).toEqual([MINE, false, 'bypass', 'out'])
  })

  it('C4 a tab switch does not reuse an answer made for the other direction', async () => {
    seed('in')
    press('out')
    type(MINE)
    tab('core')
    expect(lastPhraseCall()).toEqual({ query: MINE, route: 'out' })
  })

  const DART = { word: 'dart', meanings: [], examples: [] } as unknown as WordResult
  const fullFor = (word: string, route: 'in' | 'out') =>
    ({ correctForm: word, phonetic: '', pos: '', meanings: [], examples: [], learningRoute: route }) as never
  const seedWord = (word: string, route: 'in' | 'out') => {
    useResultStore.getState().setCombinedResult(word, { lookup: fullFor(word, route), core: fullFor(word, route) })
    useResultStore.getState().reset()
  }

  it('C4 a word missing from the dictionary is asked again for the other direction', async () => {
    seedWord('zzword', 'in')
    press('out')
    await submit('zzword')
    expect(h.word.mock.calls.at(-1)?.slice(0, 4)).toEqual(['zzword', false, 'normal', 'out'])
  })

  it('C4 a dictionary word in AI Lookup is asked again for the other direction', async () => {
    h.lookup.mockResolvedValue(DART)
    seedWord('dart', 'in')
    search().setMode('ai')
    press('out')
    await submit('dart')
    expect(h.word.mock.calls.at(-1)?.slice(0, 4)).toEqual(['dart', false, 'normal', 'out'])
    expect(useResultStore.getState().combinedResult).toBeNull()
  })

  it('C4 opening a dictionary word whose answer is for the other direction shows the dictionary only', async () => {
    h.lookup.mockResolvedValue(DART)
    press('out')
    await submit('dart')
    seedWord('dart', 'in')
    search().setMode('ai')
    await openHistory('dart')
    expect(search().mode).toBe('instant')
    expect(useResultStore.getState().combinedResult).toBeNull()
    // Same direction: the cached answer comes back in AI Lookup.
    seedWord('dart', 'out')
    await openHistory('dart')
    expect(search().mode).toBe('ai')
    expect(useResultStore.getState().combinedResult?.lookup.learningRoute).toBe('out')
  })

  it('C4 (guard) Instant mode does not paint a per-half answer made for the other direction', async () => {
    h.lookup.mockResolvedValue({ word: 'dart', meanings: [], examples: [] } as unknown as WordResult)
    useResultStore.getState().setAiFullResult('dart', { correctForm: 'dart', phonetic: '', pos: '', meanings: [], examples: [], learningRoute: 'in' } as never)
    useResultStore.getState().reset()
    press('out')
    await submit('dart')
    expect(useResultStore.getState().aiFullResult).toBeNull()
  })
})
