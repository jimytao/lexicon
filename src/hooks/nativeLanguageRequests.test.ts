/**
 * A1, P1 (lexicon-docs/14): what the AI is really asked, and what enters the learner
 * profile, for the learner's own language and for any other. Only `fetch` is faked.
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
import { getNativeLanguage } from '../services/nativeLanguage'
import { buildDiagnosticPrompts } from '../harness'
import { getPendingEvents, makeDefaultProfile, recordLookupEvent, recordSentenceCorrectionEvent, resolveCurrentLearningRoute } from '../services/profile'
import { useHistoryStore } from '../stores/historyStore'
import { useInputLanguageStore } from '../stores/inputLanguageStore'
import { useResultStore } from '../stores/resultStore'
import { useSearchStore } from '../stores/searchStore'
import { useSettingsStore } from '../stores/settingsStore'
import type { MainDictionary } from '../services/dictionaryContext'

interface Asked { system: string; user: string }
let asked: Asked[] = []
const text = (content: unknown): string => typeof content === 'string' ? content : JSON.stringify(content)
/** The two analysis halves; the small first pass asks for "senses". */
const analyses = () => asked.filter((a) => !a.system.includes('fast disambiguation pass'))
const firstPass = () => asked.filter((a) => a.system.includes('fast disambiguation pass'))

let api: ReturnType<typeof useAiLookup>
function Probe() { api = useAiLookup(); return null }

function learner(mainDictionary: MainDictionary, customNativeLanguage = '') {
  useSettingsStore.setState({ mainDictionary, customNativeLanguage })
}

beforeEach(() => {
  asked = []
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const messages = JSON.parse(String(init?.body)).messages as Array<{ role: string; content: unknown }>
    asked.push({ system: text(messages[0].content), user: text(messages.at(-1)!.content) })
    return new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ correctForm: 'satisfaction', senses: [{ zh: 's', en: 'satisfaction' }], meaning: 'm', meanings: [], examples: [] }) }, finish_reason: 'stop' }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
  resetAiSearchLane()
  useResultStore.getState().clearCache()
  useResultStore.getState().reset()
  useSearchStore.setState({ mode: 'ai', query: '', learningDirection: 'in' })
  useSettingsStore.setState({
    aiProvider: 'custom', aiEndpoint: 'https://ai.example.test/v1', aiModel: 't', aiModels: { custom: 't' }, aiApiKeys: { custom: 'k' },
    aiSpeedFirst: false, webSearchEnabled: false, enableProfileDiagnostic: false, monolingualWord: false, monolingualPhrase: false, monolingualSentence: false,
  })
  learner('en-zh')
  renderToStaticMarkup(createElement(Probe))
  api.cancelAi()
})

const word = (w: string) => api.triggerCombinedLookup(w, true, 'normal')
const phrase = (p: string) => api.triggerCombinedPhraseQuery(p, true, 'normal')

describe('A1 the learner’s own language asks for English', () => {
  it.each([['日本語', 'Japanese', '満足'], ['Русский', 'Russian', 'удовлетворение'], ['Français', 'French', 'être']])('%s word', async (typed, name, query) => {
    learner('other', typed)
    await word(query)
    expect(analyses()).toHaveLength(2)
    for (const a of analyses()) {
      expect(a.user).toContain(`${name}: ${query}`)
      expect(a.system).toContain(`- If the input is ${name.toUpperCase()}:\n  - correctForm: provide the closest natural English word`)
      expect(a.system).toContain(`${name} input (the learner's native language): produce the most natural English`)
      expect(a.system).not.toMatch(/If the input is CHINESE|cultural analyst|cultural-cognitive coach/)
      // Both halves must explain the same English word, so it is settled first.
      expect(a.system + a.user).toContain('The word being explained is: "satisfaction"')
    }
    expect(firstPass()[0].system).toContain(`The user typed ${name}`)
    const core = analyses().filter((a) => a.system.includes('native-speaker cognitive coach'))
    expect(core).toHaveLength(1)
    expect(core[0].system).toContain(`CONCEPT MAP MODE: The user typed ${name}`)
    expect(core[0].system).toContain('"en": "English candidate word/phrase"')
  })

  it('sentence', async () => {
    learner('other', '日本語')
    await phrase('丁寧に断りたいです、忙しいので。')
    expect(analyses()).toHaveLength(2)
    for (const a of analyses()) {
      expect(a.system).toContain('- If input is JAPANESE (targeting English):')
      expect(a.system).not.toContain('If input is CHINESE')
      expect(a.system).not.toMatch(/multi-language translator|cultural-cognitive coach/)
      expect(a.user).toContain('<learner_original>')
    }
  })

  it('English for that learner is explained in their language', async () => {
    learner('other', '日本語')
    await word('satisfaction')
    for (const a of analyses()) {
      expect(a.system).toContain('English input: explain and translate it in Japanese')
      expect(a.system).toContain('for Japanese native speakers learning English')
      expect(a.user).toContain('English: satisfaction')
    }
  })
})

describe('A1 any other language is translated into the native one', () => {
  it.each([
    ['en-zh', '', 'Chinese', 'je voudrais partir demain matin.'],
    ['en-zh', '', 'Chinese', 'これは日本語の文章です'],
    ['other', 'Français', 'French', '我想礼貌地拒绝他，因为我很忙。'],
    ['other', '日本語', 'Japanese', 'ich möchte heute nicht arbeiten.'],
  ] as const)('%s %s (%s): %s', async (main, typed, name, query) => {
    learner(main, typed)
    await phrase(query)
    expect(analyses()).toHaveLength(2)
    for (const a of analyses()) {
      expect(a.system).toContain(`Input in another language: translate it into ${name}`)
      expect(a.system).not.toContain('- English input:')
      expect(a.system).not.toMatch(name === 'Chinese' ? /$^/ : /If input is CHINESE/)
      expect(a.system).toMatch(/multi-language translator|cultural-cognitive coach/)
      expect(a.user).not.toMatch(/<learner_original>|<external_material>|English:/)
    }
  })
})

describe('P1 learner profile', () => {
  const events = () => getPendingEvents().map((e) => [e.type, e.wordOrContext, e.learningDirection, e.learnerLanguage])
  const look = (q: string) => recordLookupEvent(q, undefined, resolveCurrentLearningRoute(q))
  const sentence = (q: string, fixed: string) => recordSentenceCorrectionEvent(q, fixed, undefined, resolveCurrentLearningRoute(q))

  beforeEach(() => { useSettingsStore.setState({ enableProfileDiagnostic: true, aiApiKeys: {}, aiEndpoint: '' }) })

  it('other languages never enter it', () => {
    for (const direction of ['in', 'out'] as const) {
      useSearchStore.setState({ learningDirection: direction })
      look('食べる')
      sentence('je voudrais partir demain matin.', '我想明天早上出发。')
    }
    expect(events()).toEqual([])
  })

  it('native input is an expression need, never a mistake in English', () => {
    learner('other', 'Français')
    sentence('je voudrais partir demain matin.', 'I would like to leave tomorrow morning.')
    expect(events()).toEqual([['lookup', 'je voudrais partir demain matin.', 'out', 'custom:French']])
  })

  it('an English sentence with an accented word is still the learner’s English', () => {
    useSearchStore.setState({ learningDirection: 'out' })
    sentence('I go to the café yesterday.', 'I went to the café yesterday.')
    expect(events()).toEqual([['sentence', 'I go to the café yesterday.', 'out', 'zh']])
  })

  it('the periodic analysis is not told to ignore the learner’s own language', () => {
    learner('other', '日本語')
    look('満足')
    const { system } = buildDiagnosticPrompts(getPendingEvents(), makeDefaultProfile(), getNativeLanguage('custom:Japanese'))
    expect(system).toContain('OUT searches written in Japanese are expression needs')
    expect(system).toMatch(/COMPLETELY IGNORE IT[^\n]*except[^\n]*Japanese/)
  })
})

describe('K the AI settles the language when the text cannot', () => {
  /** What the first pass answers, and when. */
  function firstPassSays(inputLanguage: string | undefined, gate?: Promise<void>, fail = false) {
    const plain = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const system = text(JSON.parse(String(init?.body)).messages[0].content)
      const reply = plain(url, init)
      if (!system.includes('fast disambiguation pass')) return reply
      await reply
      await gate
      const content = fail ? 'not json' : JSON.stringify({ correctForm: 'euphemistic', senses: [{ zh: 's', en: 'euphemistic' }], inputLanguage })
      return new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
  }
  const pending = () => getPendingEvents().map((e) => [e.type, e.wordOrContext, e.learningDirection])
  const settled = () => new Promise((r) => setTimeout(r, 5))

  beforeEach(() => {
    useInputLanguageStore.setState({ languages: {} })
    useHistoryStore.setState({ words: [] })
  })

  it('K1 asks only when needed, and without naming the learner’s language as a hint', async () => {
    learner('other', '日本語')
    await word('委婉')
    expect(firstPass()[0].system).toMatch(/"inputLanguage"/)
    expect(firstPass()[0].system).toMatch(/ignore the learner's native language/)
    asked = []
    await phrase('我想礼貌地拒绝他')
    await word('食べる')
    expect(firstPass()).toHaveLength(2)
    for (const a of firstPass()) expect(a.system).not.toContain('inputLanguage')
  })

  it('K2 Chinese typed by a Japanese learner is explained as Chinese', async () => {
    learner('other', '日本語')
    firstPassSays('Chinese')
    useHistoryStore.getState().add('委婉', 'full', 'lookup', 'out')
    await word('委婉')
    expect(analyses()).toHaveLength(2)
    for (const a of analyses()) {
      expect(a.user).toContain('Chinese: 委婉')
      expect(a.system).toContain('Input in another language: translate it into Japanese')
      // The first pass read it as Japanese, so its English word is not imposed.
      expect(a.system + a.user).not.toContain('The word being explained is')
    }
    expect(useHistoryStore.getState().words[0]).toMatchObject({ word: '委婉', language: 'Chinese' })
    expect(useHistoryStore.getState().words[0]).not.toHaveProperty('direction')
    expect(useResultStore.getState().getCachedCombined('委婉', 'normal', 'irrelevant')).not.toBeNull()
    expect(useResultStore.getState().getCachedCombined('委婉', 'normal', 'out')).toBeNull()
  })

  it.each([['unsure', false], [undefined, false], ['Chinese', true]])('K4 %s (failed: %s): the native language decides', async (answer, fail) => {
    learner('other', '日本語')
    firstPassSays(answer, undefined, fail)
    await word('大丈夫')
    for (const a of analyses()) expect(a.user).toContain('Japanese: 大丈夫')
    expect(useResultStore.getState().getCachedCombined('大丈夫', 'normal', 'out')).not.toBeNull()
  })

  it('K2 a phrase in Chinese characters waits too', async () => {
    learner('en-zh')
    firstPassSays('Japanese')
    await phrase('全然問題無、大丈夫')
    expect(analyses()).toHaveLength(2)
    for (const a of analyses()) expect(a.system).toContain('Input in another language: translate it into Chinese')
  })

  it('K2 Latin letters do not wait; tag, profile and cache follow the answer', async () => {
    learner('en-vi')
    useSettingsStore.setState({ enableProfileDiagnostic: true })
    let open = () => {}
    firstPassSays('Vietnamese', new Promise((r) => { open = r }))
    useHistoryStore.getState().add('cam on ban', 'phrase', 'lookup', 'in')
    const done = phrase('cam on ban')
    await done
    expect(analyses()).toHaveLength(2)
    expect(pending()).toEqual([])
    open()
    await settled()
    expect(pending()).toEqual([['lookup', 'cam on ban', 'out']])
    expect(useHistoryStore.getState().words[0]).toMatchObject({ direction: 'out', language: 'Vietnamese' })
  })

  it('K3 while the analysis is still running, the corrected direction joins it instead of starting again', async () => {
    learner('en-vi')
    firstPassSays('Vietnamese')
    const running = api.triggerCombinedPhraseQuery('cam on ban', false, 'normal', 'in')
    await vi.waitFor(() => expect(useInputLanguageStore.getState().languages['cam on ban']).toBe('Vietnamese'))
    await api.triggerCombinedPhraseQuery('cam on ban', false, 'normal', 'out')
    await running
    expect(analyses()).toHaveLength(2)
    expect(useResultStore.getState().getCachedCombinedPhrase('cam on ban', 'normal', 'out')).not.toBeNull()
  })

  /** Hold the analyses back until the language is known, as a real model does. */
  function slowAnalyses() {
    let open = () => {}
    const gate = new Promise<void>((r) => { open = r })
    const inner = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      const system = text(JSON.parse(String(init?.body)).messages[0].content)
      const reply = await inner(url, init)
      if (!system.includes('fast disambiguation pass')) await gate
      return reply
    }))
    return () => open()
  }

  it.each(['arigatou', 'sore wa chigau'])('K3 %s: a tab flip after the correction joins the running request', async (query) => {
    learner('other', '日本語')
    firstPassSays('Japanese')
    const release = slowAnalyses()
    const trigger = query.includes(' ') ? api.triggerCombinedPhraseQuery : api.triggerCombinedLookup
    const cached = () => query.includes(' ')
      ? useResultStore.getState().getCachedCombinedPhrase(query, 'normal', 'out')
      : useResultStore.getState().getCachedCombined(query, 'normal', 'out')
    const running = trigger(query, false, 'normal', 'in')
    await settled()
    expect(useInputLanguageStore.getState().languages[query]).toBe('Japanese')
    const flip = trigger(query, false, 'normal', 'out')
    await settled()
    expect(analyses()).toHaveLength(2)
    release()
    await Promise.all([running, flip])
    expect(cached()).not.toBeNull()
  })

  it('cancelling while the language is being asked sends nothing more', async () => {
    const inner = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
      void inner(url, init)
      return new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      })
    }))
    const running = word('委婉')
    await settled()
    api.cancelAi()
    await running
    expect(firstPass()).toHaveLength(1)
    expect(analyses()).toHaveLength(0)
  })

  it('changes no history while it is switched off', async () => {
    learner('other', '日本語')
    firstPassSays('Chinese')
    useHistoryStore.getState().add('委婉', 'full', 'lookup', 'out')
    useSettingsStore.setState({ historyEnabled: false })
    await word('委婉')
    useSettingsStore.setState({ historyEnabled: true })
    expect(useInputLanguageStore.getState().languages['委婉']).toBe('Chinese')
    expect(useHistoryStore.getState().words[0]).toEqual({ word: '委婉', lookupAiMode: 'full', coreAiMode: null, direction: 'out' })
  })

  it('English stays the user’s choice', async () => {
    firstPassSays('English')
    useHistoryStore.getState().add('satisfaction', 'full', 'lookup', 'in')
    await api.triggerCombinedLookup('satisfaction', true, 'normal', 'in')
    await settled()
    expect(useHistoryStore.getState().words[0].direction).toBe('in')
    expect(useResultStore.getState().getCachedCombined('satisfaction', 'normal', 'in')).not.toBeNull()
  })
})
