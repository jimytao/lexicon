/** C1–C4 (lexicon-docs/14 §8): what the text itself settles, what the AI is asked, and what its answer changes. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0 })
})

import { getNativeLanguage } from '../services/nativeLanguage'
import { afterLanguageCheck, trackLanguageCheck, useInputLanguageStore } from '../stores/inputLanguageStore'
import { hanOrigin } from './hanOrigin'
import { classifyInput, needsLanguageCheck, parseInputLanguage, promptInputLanguage } from './inputLanguage'

const zh = getNativeLanguage('zh')
const ja = getNativeLanguage('custom:Japanese')
const vietnamese = getNativeLanguage('vi')
const english = getNativeLanguage('en')
const learn = (text: string, language: string) => useInputLanguageStore.getState().learn(text, language)

beforeEach(() => useInputLanguageStore.setState({ languages: {} }))

describe('C1 characters only one language writes', () => {
  it.each(['我想礼貌地拒绝他', '这是什么意思', '你好', '缘分', '這個怎麼說'])('%s is Chinese', (text) => {
    expect(hanOrigin(text)).toBe('Chinese')
    expect(classifyInput(text, zh)).toBe('native')
    expect(classifyInput(text, ja)).toBe('foreign')
    expect(promptInputLanguage(text, ja)).toBe('zh')
  })
  it.each(['駅', '天気', '毎日', '人々', '検討中'])('%s is Japanese', (text) => {
    expect(hanOrigin(text)).toBe('Japanese')
    expect(classifyInput(text, zh)).toBe('foreign')
    expect(classifyInput(text, ja)).toBe('native')
    expect(promptInputLanguage(text, zh)).toBe('ja')
  })
  it.each(['大丈夫', '学生', '委婉', '手紙', '这気'])('%s proves nothing', (text) => {
    expect(hanOrigin(text)).toBeNull()
    expect(classifyInput(text, zh)).toBe('native')
    expect(classifyInput(text, ja)).toBe('native')
  })
  it('counts for Cantonese learners as their own writing', () => {
    expect(classifyInput('这是什么意思', getNativeLanguage('custom:Cantonese'))).toBe('native')
  })
})

describe('C2 when the AI is asked', () => {
  it.each([['大丈夫', zh], ['大丈夫', ja], ['cam on', vietnamese], ['cam on', zh], ['arigatou', ja], ['satisfaction', zh], ['cam on', english]])('%s', (text, spec) => {
    expect(needsLanguageCheck(text, spec)).toBe(true)
  })
  it.each([
    ['我想礼貌地拒绝他', ja], ['食べる', zh], ['사랑', zh], ['cảm ơn', vietnamese], ['corazón', zh], ['I want to decline politely.', zh], ['the corazón', zh],
    ['大丈夫', vietnamese], ['大丈夫', english], ['любовь', zh], ['123', zh], ['', zh],
  ])('not for %s', (text, spec) => {
    expect(needsLanguageCheck(text, spec)).toBe(false)
  })
  it('only once per text', () => {
    learn('大丈夫', 'Japanese')
    expect(needsLanguageCheck(' 大丈夫 ', zh)).toBe(false)
  })
})

describe('C3 what its answer changes', () => {
  it('a certain answer wins over the native language', () => {
    learn('委婉', 'Chinese')
    learn('手紙', 'Japanese')
    expect([classifyInput('委婉', ja), promptInputLanguage('委婉', ja)]).toEqual(['foreign', 'zh'])
    expect([classifyInput('委婉', zh), promptInputLanguage('委婉', zh)]).toEqual(['native', 'zh'])
    expect([classifyInput('手紙', zh), promptInputLanguage('手紙', zh)]).toEqual(['foreign', 'ja'])
    expect([classifyInput('手紙', ja), promptInputLanguage('手紙', ja)]).toEqual(['native', 'custom:Japanese'])
  })
  it('also for Latin letters', () => {
    learn('Cam on', 'Vietnamese')
    expect(classifyInput('cam on', vietnamese)).toBe('native')
    expect(classifyInput('cam on', zh)).toBe('foreign')
    expect(promptInputLanguage('cam on', zh)).toBe('other')
    learn('arigatou', 'Japanese')
    expect(classifyInput('arigatou', ja)).toBe('native')
    expect(promptInputLanguage('arigatou', zh)).toBe('ja')
    learn('satisfaction', 'English')
    expect(classifyInput('satisfaction', ja)).toBe('english')
  })
  it('a variety is the same language; an unlisted native language keeps unlisted answers', () => {
    learn('chuchichaeschtli', 'Swiss German')
    expect(classifyInput('chuchichaeschtli', getNativeLanguage('custom:German'))).toBe('native')
    learn('salve amice', 'Latin')
    expect(classifyInput('salve amice', getNativeLanguage('custom:Ligurian'))).toBe('native')
    expect(classifyInput('salve amice', zh)).toBe('foreign')
    expect(classifyInput('salve amice', english)).toBe('foreign')
    learn('委婉', 'Chinese')
    expect(classifyInput('委婉', getNativeLanguage('custom:Cantonese'))).toBe('native')
    learn('cam on', 'Vietnamese')
    expect(classifyInput('cam on', getNativeLanguage('custom:Ligurian'))).toBe('foreign')
  })
  it('a word that is also an object key is only a word', () => {
    expect(classifyInput('constructor', zh)).toBe('english')
    expect(needsLanguageCheck('constructor', zh)).toBe(true)
  })
  it('cannot overrule what the text already proves', () => {
    for (const [text, wrong] of [['我想礼貌地拒绝他', 'Japanese'], ['食べる', 'Chinese'], ['I want to go', 'French'], ['cảm ơn', 'English']]) {
      const before = classifyInput(text, zh)
      learn(text, wrong)
      expect(classifyInput(text, zh)).toBe(before)
    }
  })
})

describe('C4 reading the answer', () => {
  it.each([['大丈夫', 'Japanese', 'Japanese'], ['大丈夫', ' chinese ', 'Chinese'], ['委婉', '中文', 'Chinese'], ['cam on', 'Vietnamese', 'Vietnamese'], ['chat', 'Canadian French', 'Canadian French']])('%s: %s', (text, raw, expected) => {
    expect(parseInputLanguage(text, raw)).toBe(expected)
  })
  it.each([
    ['大丈夫', 'unsure'], ['大丈夫', 'Unsure.'], ['大丈夫', 'Chinese or Japanese'], ['大丈夫', 'Chinese/Japanese'], ['大丈夫', 'English'], ['大丈夫', 'Kanji'],
    ['chat', 'English or French'], ['chat', 'unknown'], ['chat', ''], ['chat', null], ['chat', undefined], ['chat', 3], ['chat', ['French']], ['chat', 'English, French'],
  ])('%s: %j is no answer', (text, raw) => {
    expect(parseInputLanguage(text, raw)).toBeUndefined()
  })
})

describe('waiting for a running check', () => {
  it('runs at once when there is none, else after it ends, whether it worked or not', async () => {
    const calls: string[] = []
    afterLanguageCheck('dart', () => calls.push('now'))
    expect(calls).toEqual(['now'])
    let fail = () => {}
    trackLanguageCheck('委婉', new Promise((_, reject) => { fail = () => reject(new Error('offline')) }))
    afterLanguageCheck(' 委婉 ', () => calls.push('later'))
    await Promise.resolve()
    expect(calls).toEqual(['now'])
    fail()
    await new Promise((r) => setTimeout(r))
    expect(calls).toEqual(['now', 'later'])
    afterLanguageCheck('委婉', () => calls.push('again'))
    expect(calls).toEqual(['now', 'later', 'again'])
  })
})
