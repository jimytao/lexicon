/**
 * H1 (lexicon-docs/14): the history tag and the route sent to the AI follow the
 * language that was typed. Real App, stores and routing; views, dictionary and the
 * AI request layer are fakes (same setup as App.historyDirection.test.ts).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LearningDirection, Mode } from './types'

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
import { clearPendingEvents, getPendingEvents } from './services/profile'
import { useHistoryStore } from './stores/historyStore'
import { trackLanguageCheck, useInputLanguageStore } from './stores/inputLanguageStore'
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

const EN = 'i want to decline politely.'
const ZH = '我想礼貌地拒绝他，因为我很忙。'
const JA = 'これは日本語の文章です'
const FR = 'je voudrais partir demain matin.'

function use(mainDictionary: 'en-zh' | 'other', customNativeLanguage = '') {
  useSettingsStore.setState({ historyEnabled: true, enableProfileDiagnostic: false, mainDictionary, customNativeLanguage })
  renderToStaticMarkup(createElement(App))
}
const listed = (w: string) => useHistoryStore.getState().words.find((e) => e.word === w)

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useHistoryStore.getState().clear()
  useResultStore.getState().clearCache()
  useResultStore.getState().reset()
  search().clear()
  search().setMode('instant')
  press('in')
  for (const f of [h.word, h.phrase, h.force, h.lookup]) f.mockReset()
  h.lookup.mockResolvedValue(null)
  use('en-zh')
})

describe('native language', () => {
  it('is OUT even with the button on IN, and the button keeps the user’s choice', async () => {
    await submit(ZH)
    expect(lastPhraseCall()).toEqual({ query: ZH, route: 'out' })
    expect(tags()).toEqual({ [ZH]: 'out' })
    await submit(EN)
    expect(button()).toBe('in')
    expect(tags()[EN]).toBe('in')
  })

  it('also for words, ✨ and an unsubmitted tab click', async () => {
    await submit('满足')
    expect(h.word.mock.calls.at(-1)?.[3]).toBe('out')
    await forceAi(ZH)
    expect(h.force).toHaveBeenLastCalledWith(ZH, 'out')
    type('委婉')
    tab('core')
    expect(h.word.mock.calls.at(-1)?.[3]).toBe('out')
    expect(tags()).toEqual({ '满足': 'out', [ZH]: 'out', '委婉': 'out' })
  })

  it('follows the typed native language', async () => {
    use('other', '日本語')
    await submit(JA)
    expect(tags()).toEqual({ [JA]: 'out' })
    await submit(FR)
    expect(tags()[FR]).toBeUndefined()
    use('other', 'Français')
    await submit(FR)
    expect(tags()[FR]).toBe('out')
  })
})

describe('any other language', () => {
  it('is answered and listed, but carries no tag', async () => {
    for (const d of ['in', 'out'] as const) {
      press(d)
      for (const text of [JA, FR]) {
        await submit(text)
        expect(lastPhraseCall()).toEqual({ query: text, route: 'irrelevant' })
        expect(listed(text)).toBeDefined()
        expect(listed(text)).not.toHaveProperty('direction')
      }
      expect(button()).toBe(d)
    }
  })

  it('stays untagged through ✨ and an unsubmitted tab click', async () => {
    press('out')
    await forceAi(JA)
    type(FR)
    tab('core')
    expect(listed(JA)).not.toHaveProperty('direction')
    expect(listed(FR)).toBeDefined()
    expect(listed(FR)).not.toHaveProperty('direction')
  })

  it('looking it up again removes a tag saved by an older version; reopening leaves it', async () => {
    const old = () => useHistoryStore.setState({ words: [{ word: JA, lookupAiMode: 'phrase', coreAiMode: 'phrase', direction: 'out' }] })
    old()
    await openHistory(JA)
    expect(lastPhraseCall()?.route).toBe('irrelevant')
    expect(listed(JA)?.direction).toBe('out')
    await submit(JA)
    expect(listed(JA)).not.toHaveProperty('direction')
    expect(listed(JA)?.coreAiMode).toBe('phrase')
    old()
    await forceAi(JA)
    expect(listed(JA)).not.toHaveProperty('direction')
  })
})

it('a native entry tagged IN by an older version is asked as OUT and corrected on the next lookup', async () => {
  useHistoryStore.setState({ words: [{ word: ZH, lookupAiMode: 'phrase', coreAiMode: null, direction: 'in' }] })
  await openHistory(ZH)
  expect(lastPhraseCall()?.route).toBe('out')
  await submit(ZH)
  expect(tags()).toEqual({ [ZH]: 'out' })
})

it('changing only the typed language cancels requests made for the old one', () => {
  const app = readFileSync(join(__dirname, 'App.tsx'), 'utf8')
  expect(app).toMatch(/const routingKey = `[^`]*\$\{customNativeLanguage\}/)
})

describe('lookups recorded for the profile', () => {
  const hit = (word: string) => ({ word, phonetic: '', pos: '', meanings: [], examples: [] })
  const recorded = () => getPendingEvents().map((e) => [e.type, e.wordOrContext, e.learningDirection])

  beforeEach(() => {
    clearPendingEvents()
    useSettingsStore.setState({ enableProfileDiagnostic: true })
    return () => useSettingsStore.setState({ enableProfileDiagnostic: false })
  })

  it('a phrase the dictionary has counts once, like a word, in every mode', async () => {
    h.lookup.mockImplementation(async (w: string) => hit(w))
    for (const mode of ['instant', 'ai', 'core'] as const) {
      clearPendingEvents()
      search().setMode(mode)
      await submit('give up')
      await submit('give')
      expect(recorded()).toEqual([['lookup', 'give up', 'in'], ['lookup', 'give', 'in']])
    }
    press('out')
    clearPendingEvents()
    await submit('break the ice')
    expect(recorded()).toEqual([['lookup', 'break the ice', 'out']])
  })

  it('a phrase it does not have, or a sentence, is left to the AI answer, which records it', async () => {
    await submit('decline politely')
    await submit(EN)
    expect(h.phrase).toHaveBeenCalledTimes(2)
    expect(recorded()).toEqual([])
    await submit('unlisted')
    expect(recorded()).toEqual([['lookup', 'unlisted', 'in']])
  })

  it('reopening from history or another language records nothing', async () => {
    h.lookup.mockImplementation(async (w: string) => hit(w))
    await openHistory('give up')
    await submit('je voudrais partir')
    expect(recorded()).toEqual([])
  })
})

describe('P2 while the AI is still telling the language', () => {
  const recorded = () => getPendingEvents().map((e) => [e.wordOrContext, e.learningDirection])
  let answer = async (_language?: string) => {}

  beforeEach(() => {
    clearPendingEvents()
    useInputLanguageStore.setState({ languages: {} })
    use('other', '日本語')
    useSettingsStore.setState({ enableProfileDiagnostic: true })
    h.word.mockImplementation((w: string) => {
      let finish = () => {}
      trackLanguageCheck(w, new Promise<void>((r) => { finish = r }))
      answer = async (language) => {
        if (language) useInputLanguageStore.getState().learn(w, language)
        finish()
        await new Promise((r) => setTimeout(r))
      }
    })
    return () => useSettingsStore.setState({ enableProfileDiagnostic: false })
  })

  it('nothing is recorded, and another language never is', async () => {
    await submit('委婉')
    expect(recorded()).toEqual([])
    await answer('Chinese')
    expect(recorded()).toEqual([])
    // Everything after it uses the corrected route, without another submit.
    tab('core')
    expect(h.word.mock.calls.at(-1)?.[3]).toBe('irrelevant')
  })

  it('unsure falls back to the native language, English to the button', async () => {
    await submit('大丈夫')
    await answer()
    await submit('satisfaction')
    press('out')
    await answer('English')
    expect(recorded()).toEqual([['大丈夫', 'out'], ['satisfaction', 'in']])
  })
})
