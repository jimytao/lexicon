/** N1–N3, S1 (lexicon-docs/14): a native language the user types in. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const storage = vi.hoisted(() => {
  const map = new Map<string, string>()
  const localStorage = {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)) },
    removeItem: (k: string) => { map.delete(k) },
    key: (i: number) => [...map.keys()][i] ?? null,
  }
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('window', { localStorage, innerWidth: 1280 })
  return map
})

import { buildCombinedPhrasePrompt, buildCombinedWordPrompt } from './aiCombinedPrompt'
import { buildPhrasePrompt } from './aiPhrasePrompt'
import { resolveDictionaryContext, resolveLearnerLanguagePolicy, resolveNativeLanguage, type DictionaryRoutingSettings } from './dictionaryContext'
import { cleanLanguageName } from './languageNames'
import { buildInputDirectionRule, buildNativeLanguageContract, getNativeLanguage, resolveCustomLanguage } from './nativeLanguage'
import { useResultStore } from '../stores/resultStore'
import { useSettingsStore } from '../stores/settingsStore'

const other = (customNativeLanguage: string, over: Partial<DictionaryRoutingSettings> = {}): DictionaryRoutingSettings => ({
  mainDictionary: 'other', customNativeLanguage,
  monolingualWord: false, monolingualPhrase: false, monolingualSentence: false, ...over,
})
const nameOf = (typed: string) => resolveNativeLanguage('satisfaction', other(typed)).name

describe('N1 the typed name', () => {
  it.each([
    ['Japanese', ['日本語', 'japanese', ' JAPANESE ', '日语', '日文', '日本语', 'にほんご', 'Japan', '日本']],
    ['French', ['Français', 'francais', 'FRENCH', '法语', '法文', 'フランス語', 'France']],
    ['German', ['Deutsch', 'german', '德语', 'ドイツ語']],
    ['Italian', ['Italiano', 'italian', '意大利语', 'Italy']],
    ['Spanish', ['Español', 'espanol', '西班牙语']],
    ['Korean', ['한국어', 'korean', '韩语', '韓国語']],
    ['Russian', ['Русский', 'russian', '俄语']],
    ['Portuguese', ['Português', 'portugues', '葡萄牙语']],
  ])('%s is recognised however it is written', (name, spellings) => {
    for (const typed of spellings) expect(nameOf(typed), typed).toBe(name)
  })

  it('an unknown name reaches the AI as typed', () => {
    expect(nameOf('Schwiizerdütsch')).toBe('Schwiizerdütsch')
    expect(nameOf('Brazilian Portuguese')).toBe('Brazilian Portuguese')
  })

  it('cannot break the JSON schema or the lines it is written into', () => {
    expect(cleanLanguageName('  Kling"on\n\n{x}\\ `lang`  ')).toBe('Klingon x lang')
    expect(cleanLanguageName('a'.repeat(200)).length).toBeLessThanOrEqual(40)
    expect(cleanLanguageName(undefined)).toBe('')
    expect(resolveCustomLanguage('  \n ')).toBeNull()
    expect(resolveCustomLanguage('"{}"')).toBeNull()
  })
})

describe('N2 routing', () => {
  it('a typed language has no dictionary file and is its own learner identity', () => {
    expect(resolveDictionaryContext('satisfaction', other('日本語'))).toEqual({
      queryType: 'word', dictionaryTarget: null, explanationLanguage: 'custom:Japanese', isMonolingual: false,
    })
    const policy = resolveLearnerLanguagePolicy('satisfaction', other('日本語'))
    expect(policy).toMatchObject({ nativeLanguage: 'custom:Japanese', supportLanguage: 'custom:Japanese', profileLanguage: 'custom:Japanese' })
    expect(resolveLearnerLanguagePolicy('x', other('Japanese'))).toEqual(policy)
    expect(resolveLearnerLanguagePolicy('x', other('French')).profileLanguage).not.toBe(policy.profileLanguage)
  })

  it('a language that has a dictionary uses it', () => {
    expect(resolveDictionaryContext('dart', other('中文'))).toMatchObject({ dictionaryTarget: 'enzh', explanationLanguage: 'zh' })
    expect(resolveDictionaryContext('dart', other('Tiếng Việt'))).toMatchObject({ dictionaryTarget: 'envi', explanationLanguage: 'vi' })
    expect(resolveDictionaryContext('dart', other('English'))).toMatchObject({ dictionaryTarget: 'enen', isMonolingual: true })
  })

  it('nothing typed yet behaves like English-English', () => {
    expect(resolveDictionaryContext('dart', other(''))).toMatchObject({ dictionaryTarget: 'enen', explanationLanguage: 'en' })
    expect(resolveDictionaryContext('dart', { ...other(''), customNativeLanguage: undefined as never })).toMatchObject({ explanationLanguage: 'en' })
  })

  it('monolingual switches still win, per query type', () => {
    const s = other('日本語', { monolingualWord: true })
    expect(resolveDictionaryContext('dart', s)).toMatchObject({ dictionaryTarget: 'enen', isMonolingual: true })
    expect(resolveDictionaryContext('break the ice', s)).toMatchObject({ dictionaryTarget: null, explanationLanguage: 'custom:Japanese' })
  })

  it('a leftover typed name is ignored while a real dictionary is selected', () => {
    expect(resolveDictionaryContext('dart', { ...other('日本語'), mainDictionary: 'en-zh' })).toMatchObject({ explanationLanguage: 'zh', dictionaryTarget: 'enzh' })
  })
})

describe('N3 prompts', () => {
  const MODULES = ['dictionary', 'coreConcept', 'etymology', 'synonyms', 'chunks', 'collocations', 'wordGraph', 'usageScenes', 'examples', 'culture'].map((id) => ({ id, enabled: true }))
  const prompts = (typed: string, lang: string) => {
    const explanationLanguage = resolveDictionaryContext('dart', other(typed)).explanationLanguage
    return [
      buildPhrasePrompt({ modules: MODULES, lang, queryType: 'phrase', explanationLanguage }),
      buildPhrasePrompt({ modules: MODULES, lang, queryType: 'sentence', cognitive: 'core', explanationLanguage }),
      buildCombinedWordPrompt({ lookupModules: MODULES, coreModules: MODULES, lang, explanationLanguage }),
      buildCombinedPhrasePrompt({ lookupModules: MODULES, coreModules: MODULES, lang, queryType: 'sentence', explanationLanguage }),
    ]
  }

  it.each([['日本語', 'Japanese'], ['Français', 'French'], ['Schwiizerdütsch', 'Schwiizerdütsch']])('%s: every prompt asks for %s and nothing else', (typed, name) => {
    for (const lang of ['en', 'other']) {
      for (const prompt of prompts(typed, lang)) {
        expect(prompt).toContain(`The learner's native language is ${name}.`)
        expect(prompt.endsWith(buildNativeLanguageContract(resolveNativeLanguage('dart', other(typed))))).toBe(true)
        expect(prompt).not.toMatch(/Chinese native speakers|Chinese-to-English|in Chinese|Vietnamese|[㐀-鿿]|custom:/)
      }
    }
  })

  it('warns the AI when the native language shares the alphabet with English', () => {
    const rule = /may actually be French/
    expect(prompts('Français', 'en')[0]).toMatch(rule)
    expect(prompts('Schwiizerdütsch', 'en')[0]).toMatch(/may actually be Schwiizerdütsch/)
    expect(prompts('日本語', 'en')[0]).not.toMatch(/may actually be/)
    // Vietnamese typed without its accents ("cam on") looks like English too.
    expect(buildInputDirectionRule(getNativeLanguage('vi'), 'en')).toMatch(/may actually be Vietnamese/)
    expect(buildInputDirectionRule(getNativeLanguage('zh'), 'en')).not.toMatch(/may actually be/)
  })

  it('keeps the built-in languages as they were', () => {
    expect(getNativeLanguage('zh').name).toBe('Chinese')
    expect(getNativeLanguage('vi').dictionaryTarget).toBe('envi')
    expect(getNativeLanguage(undefined).code).toBe('zh')
  })
})

describe('S1 the saved setting', () => {
  const settings = () => useSettingsStore.getState()
  const fillCache = () => useResultStore.setState({ combinedCache: { dart: {} as never }, combinedResult: {} as never })
  const cached = () => Object.keys(useResultStore.getState().combinedCache).length

  beforeEach(() => { settings().setMainDictionary('en-zh'); settings().setCustomNativeLanguage?.('') })
  afterEach(() => { storage.clear() })

  it('is cleaned when set, and drops answers written in the old language', () => {
    settings().setMainDictionary('other')
    fillCache()
    settings().setCustomNativeLanguage(' 日本語\n')
    expect(settings().customNativeLanguage).toBe('日本語')
    expect(cached()).toBe(0)
    expect(useResultStore.getState().combinedResult).toBeNull()
  })

  it('keeps the answers when nothing really changed', () => {
    settings().setMainDictionary('other')
    settings().setCustomNativeLanguage('日本語')
    fillCache()
    settings().setCustomNativeLanguage(' 日本語 ')
    expect(cached()).toBe(1)
  })

  it('survives a reload', async () => {
    settings().setMainDictionary('other')
    settings().setCustomNativeLanguage('Français')
    const saved = storage.get('lexicon-settings')!
    settings().setMainDictionary('en-zh')
    settings().setCustomNativeLanguage('')
    storage.set('lexicon-settings', saved)
    await useSettingsStore.persist.rehydrate()
    expect(settings().mainDictionary).toBe('other')
    expect(settings().customNativeLanguage).toBe('Français')
  })

  it('settings saved by older versions, or damaged ones, still load', async () => {
    storage.set('lexicon-settings', JSON.stringify({ state: { mainDictionary: 'en-vi' }, version: 0 }))
    await useSettingsStore.persist.rehydrate()
    expect(settings().mainDictionary).toBe('en-vi')
    storage.set('lexicon-settings', JSON.stringify({ state: { mainDictionary: 'nope', customNativeLanguage: 5 }, version: 0 }))
    await useSettingsStore.persist.rehydrate()
    expect(settings().mainDictionary).toBe('en-zh')
    expect(typeof settings().customNativeLanguage).toBe('string')
  })
})
