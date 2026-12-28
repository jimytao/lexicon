/** L1, L2, M11 (lexicon-docs/14): what language was typed, and which tag that allows. */
import { describe, expect, it } from 'vitest'
import type { DictionaryRoutingSettings, MainDictionary } from '../services/dictionaryContext'
import { resolveNativeLanguage } from '../services/dictionaryContext'
import { classifyInput } from './inputLanguage'
import { directionLock, resolveLearningRoute } from './learningDirection'

const dict = (mainDictionary: MainDictionary, customNativeLanguage = ''): DictionaryRoutingSettings => ({
  mainDictionary, customNativeLanguage, monolingualWord: false, monolingualPhrase: false, monolingualSentence: false,
})
const other = (name: string) => dict('other', name)
const kind = (text: string, s: DictionaryRoutingSettings) => classifyInput(text, resolveNativeLanguage(text, s))
const routes = (text: string, s: DictionaryRoutingSettings) => [resolveLearningRoute(text, 'in', s), resolveLearningRoute(text, 'out', s)]

const ZH = dict('en-zh')
const VI = dict('en-vi')
const EN = dict('en-en')

/** Text in a language, for a learner whose native language it is. */
const NATIVE: Array<[string, DictionaryRoutingSettings, string[]]> = [
  ['zh', ZH, ['满足', '我想礼貌地拒绝他', '這個怎麼說', '帮我改一下 hello world']],
  ['vi', VI, ['không', 'tính tham lam', 'cà phê', 'Tôi muốn diễn đạt điều này', 'toi muon noi dieu nay']],
  ['ja', other('日本語'), ['勉強', '食べる', 'コーヒー', '丁寧に断りたいです。', '大丈夫']],
  ['ko', other('Korean'), ['사랑', '정중하게 거절하고 싶어요']],
  ['ru', other('Русский'), ['любовь', 'Я хочу вежливо отказаться.']],
  ['ar', other('Arabic'), ['حب', 'أريد أن أرفض بأدب']],
  ['th', other('ไทย'), ['ความรัก']],
  ['hi', other('हिन्दी'), ['प्यार']],
  ['el', other('Greek'), ['αγάπη']],
  ['fr', other('Français'), ['Bonjour, comment allez-vous ?', 'je voudrais partir demain', 'être', "je ne sais pas ce que c'est", 'merci', 'café']],
  ['de', other('German'), ['Guten Morgen, wie geht es dir?', 'ich möchte höflich ablehnen', 'schön', 'danke', 'was ist das für ein Buch']],
  ['es', other('Español'), ['Hola, cómo estás', 'no quiero ir a la fiesta porque estoy cansado', 'mañana', 'gracias']],
  ['it', other('Italiano'), ['vorrei rifiutare gentilmente', 'grazie', 'perché non vuoi venire questa sera']],
  ['pt', other('Português'), ['não quero ir', 'obrigado', 'eu quero uma coisa']],
  ['a variety of a listed one', other('Canadian French'), ['merci', 'je voudrais partir demain']],
  ['unlisted, named in its own script', other('Татарча'), ['мәхәббәт']],
  ['unlisted, other script', other('አማርኛ'), ['ፍቅር']],
  ['unlisted, same alphabet', other('Íslenska'), ['Ég vil fara']],
]
const ENGLISH = ['dart', 'break the ice', 'I want to decline politely.', 'I went to the café yesterday.', 'she has a certain naïveté about the world', 'Los Angeles', 'The die is cast.', 'Come as you are', "What's your résumé like?", 'MIT is in Boston', 'Rooms cost £50 per person, per night.', 'Someone was screaming for help.', 'They come once per week.', 'la-la land', 'He met a van driver.', 'a café in Paris', 'β-carotene']
const FOREIGN: Array<[string, DictionaryRoutingSettings, string[]]> = [
  ['Chinese learner', ZH, ['こんにちは', '食べる', '사랑', 'любовь', 'Tôi muốn nói điều này', 'Bonjour, comment allez vous?', 'je voudrais partir demain', 'ich bin heute sehr müde', 'quiero una cosa pero no tengo', 'vorrei una cosa']],
  ['Vietnamese learner', VI, ['满足', 'こんにちは', 'Bonjour, je voudrais un café', 'corazón']],
  ['Japanese learner', other('日本語'), ['사랑', 'любовь', 'je voudrais partir demain', 'Tôi muốn nói điều này']],
  ['French learner', other('French'), ['满足', 'こんにちは', 'ich möchte höflich ablehnen', 'quiero una cosa pero no tengo', 'любовь']],
  ['Russian learner', other('Russian'), ['满足', 'こんにちは', 'أريد']],
  ['learner of an unlisted language', other('አማርኛ'), ['满足', 'こんにちは', '사랑', 'je voudrais partir demain', 'corazón']],
  ['learner whose language is named in Chinese', other('冰岛语'), ['满足', 'こんにちは']],
  ['English-English', EN, ['ፍቅር', '满足', 'こんにちは', 'Tôi muốn nói điều này']],
]

describe('L1 which language was typed', () => {
  it.each(NATIVE)('%s: the learner’s own language', (_code, s, texts) => {
    for (const text of texts) expect(kind(text, s), text).toBe('native')
  })
  it('English stays English for every learner, loanwords and names included', () => {
    for (const s of [ZH, VI, EN, ...NATIVE.map(([, n]) => n)]) {
      for (const text of ENGLISH) expect(kind(text, s), `${s.customNativeLanguage || s.mainDictionary}: ${text}`).toBe('english')
    }
  })
  it('an accented word from the English dictionary is English, except to those it was borrowed from', () => {
    for (const s of [ZH, VI, EN, other('日本語'), other('Italian')]) {
      for (const text of ['café', 'cliché', 'fiancée', 'piñata']) expect(kind(text, s), text).toBe('english')
    }
    expect(kind('cliché', other('French'))).toBe('native')
    expect(kind('piñata', other('Spanish'))).toBe('native')
  })
  it.each(FOREIGN)('%s: any other language', (_who, s, texts) => {
    for (const text of texts) expect(kind(text, s), text).toBe('foreign')
  })
  it('text without letters is no language', () => {
    for (const text of ['', '  ', '12345', '?!', '😀']) expect(kind(text, other('አማርኛ')), text).toBe('none')
  })
})

describe('L2 the tag follows the language', () => {
  it('R1 English: the button decides', () => {
    for (const text of ENGLISH) {
      expect(routes(text, ZH), text).toEqual(['in', 'out'])
      expect(directionLock(text, ZH), text).toBeNull()
    }
  })
  it.each(NATIVE)('R2 %s: always OUT', (_code, s, texts) => {
    for (const text of texts) {
      expect(routes(text, s), text).toEqual(['out', 'out'])
      expect(directionLock(text, s), text).toBe('out')
    }
  })
  it.each(FOREIGN)('R3 %s: no tag', (_who, s, texts) => {
    for (const text of texts) {
      expect(routes(text, s), text).toEqual(['irrelevant', 'irrelevant'])
      expect(directionLock(text, s), text).toBe('irrelevant')
    }
  })
  it('an empty box leaves the button free', () => {
    expect(directionLock('', ZH)).toBeNull()
    expect(directionLock('   ', ZH)).toBeNull()
  })
  it('monolingual mode has no native language for that query type', () => {
    const s = { ...other('日本語'), monolingualWord: true }
    expect(routes('勉強', s)).toEqual(['irrelevant', 'irrelevant'])
    expect(routes('丁寧に断りたいです。', s)).toEqual(['out', 'out'])
  })
})

describe('M11 metamorphic', () => {
  const texts = [...NATIVE.flatMap(([, , t]) => t), ...ENGLISH, ...FOREIGN.flatMap(([, , t]) => t)]

  it('only English depends on the button', () => {
    for (const s of [ZH, VI, EN, ...NATIVE.map(([, n]) => n)]) {
      for (const text of texts) {
        const [a, b] = routes(text, s)
        expect(a !== b, `${s.customNativeLanguage || s.mainDictionary}: ${text}`).toBe(kind(text, s) === 'english')
      }
    }
  })
  it('spelling the language differently changes nothing', () => {
    for (const names of [['日本語', 'Japanese', '日语'], ['Français', 'french', '法语'], ['Русский', 'Russian']]) {
      for (const text of texts) {
        const [first, ...rest] = names.map((n) => routes(text, other(n)))
        for (const r of rest) expect(r, `${names[0]}: ${text}`).toEqual(first)
      }
    }
  })
  it('surrounding spaces and casing change nothing', () => {
    for (const s of [ZH, other('French'), other('German')]) {
      for (const text of texts) expect(kind(`  ${text.toUpperCase()}  `, s), text).toBe(kind(text, s))
    }
  })
})
