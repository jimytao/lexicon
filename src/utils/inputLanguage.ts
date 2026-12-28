/**
 * What language did the learner type? One answer, shared by the IN / OUT tag, the
 * learner profile and the AI prompts, so they can never disagree about the same text.
 */
import { detectLanguage } from '../stores/searchStore'
import type { NativeLanguageSpec } from '../services/nativeLanguage'
import {
  KNOWN_LANGUAGES, cleanLanguageName, findKnownLanguage, findRelatedLanguage, type KnownLanguage, type Script,
} from '../services/languageNames'
import { learnedLanguage } from '../stores/inputLanguageStore'
import { hanOrigin } from './hanOrigin'

export type InputKind = 'english' | 'native' | 'foreign' | 'none'

const SCRIPT_PATTERNS: ReadonlyArray<readonly [Script, RegExp]> = [
  ['Hangul', /\p{Script=Hangul}/gu],
  ['Kana', /[\p{Script=Hiragana}\p{Script=Katakana}]/gu],
  ['Han', /\p{Script=Han}/gu],
  ['Cyrillic', /\p{Script=Cyrillic}/gu],
  ['Arabic', /\p{Script=Arabic}/gu],
  ['Hebrew', /\p{Script=Hebrew}/gu],
  ['Greek', /\p{Script=Greek}/gu],
  ['Devanagari', /\p{Script=Devanagari}/gu],
  ['Bengali', /\p{Script=Bengali}/gu],
  ['Tamil', /\p{Script=Tamil}/gu],
  ['Telugu', /\p{Script=Telugu}/gu],
  ['Thai', /\p{Script=Thai}/gu],
  ['Lao', /\p{Script=Lao}/gu],
  ['Khmer', /\p{Script=Khmer}/gu],
  ['Myanmar', /\p{Script=Myanmar}/gu],
  ['Georgian', /\p{Script=Georgian}/gu],
  ['Armenian', /\p{Script=Armenian}/gu],
]
const EAST_ASIAN: ReadonlySet<Script> = new Set(['Hangul', 'Kana', 'Han'])

/** Any Korean, Japanese or Chinese letter decides; other alphabets must not be outnumbered ("β-carotene"). */
function scriptOf(text: string): Script | null {
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  if (letters === 0) return null
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0
  for (const [script, pattern] of SCRIPT_PATTERNS) {
    const count = text.match(pattern)?.length ?? 0
    if (count > 0 && (EAST_ASIAN.has(script) || count >= latin)) return script
  }
  return latin * 2 >= letters ? 'Latin' : 'Other'
}

interface LatinTraits {
  name: string
  marks: ReadonlySet<string>
  strong: ReadonlySet<string>
  common: ReadonlySet<string>
}

const wordSet = (list = '') => new Set(list.split(' ').filter(Boolean))
const LATIN_LANGUAGES: readonly LatinTraits[] = KNOWN_LANGUAGES
  .filter((l) => l.scripts.includes('Latin') && l.builtin !== 'en')
  .map((l) => ({ name: l.name, marks: new Set(l.marks ?? ''), strong: wordSet(l.strong), common: wordSet(l.common) }))

/** Letters that, among the languages above, mark Vietnamese unless the learner's own language has them. */
const VIETNAMESE_MARKS = /[ăđơưảạắằẳẵặấầẩẫậẻẽẹếềểễệỉĩịỏọốồổỗộớờởỡợủũụứừửữựỷỹỵ]/
/** Vietnamese writes one syllable per word, so "corazón" is not Vietnamese although it has the letter. */
const isSyllable = (token: string) => /^[^aeiouy]*[aeiouy]+[^aeiouy]*$/.test(token.normalize('NFD').replace(/\p{M}/gu, ''))
const ENGLISH_WORDS = wordSet("the and is are you to of with it that this have has had she they we what what's my your be been at from by or if about how when where why not don't can will would could should there their her his him its it's i'm just like want went yesterday")
/** Accented words that English uses too: headwords of lexicon.db, then common ones it lists without accents. */
const ENGLISH_LOANWORDS = wordSet(
  'appliqué après attaché açai blasé bodhrán boutonnière brûlée béchamel bête cafetière caffè canapé chargé ' +
  'cliché communiqué compère consommé cortège coupé crudités crèche crème crêpe curaçao célèbre côte cœur ' +
  'diamanté divorcé divorcée doppelgänger dragée dáil décolletage découpage déjà déshabillé détente entrepôt ' +
  'entrée exposé fiancé fiancée flambé frappé fáil föhn glacé grâce habitué hôte idée ingénue jalapeño lamé ' +
  'lumière macramé manqué maître mañana monégasque mâché ménage métier möbius niña niño née olé outré passé ' +
  'percé pietà piqué pièce piñata protégé príncipe purée pâté recherché risqué rosé roué résistance résumé ' +
  'sauté scène siècle soignée soirée soufflé soupçon são théâtre tomé touché tête vicuña à ça émigré épée ' +
  'étude être œil ' +
  'café cafés clichés résumés naïve naïvely naïveté façade façades décor début débuts première séance matinée rôle élite über',
)
/** Also words of other languages, so they weigh half. */
const SHARED_ENGLISH_WORDS = wordSet('a i in on no me as he so do was for an but all')

interface LatinScore {
  language: LatinTraits
  score: number
  /** Recognised by its words, not only by its accents. */
  byWords: boolean
  claims: boolean
}

const accentsOf = (token: string) => [...token].filter((ch) => ch > '\x7f')

function scoreLatin(tokens: string[], language: LatinTraits): LatinScore {
  let hits = 0
  let marked = 0
  let strong = false
  for (const token of tokens) {
    const accents = accentsOf(token)
    const vietnamese = language.name === 'Vietnamese'
    if (vietnamese && !isSyllable(token)) continue
    if (language.strong.has(token) || (vietnamese && VIETNAMESE_MARKS.test(token))) { hits += 1; strong = true }
    else if (language.common.has(token)) hits += 1
    else if (accents.length > 0 && accents.every((ch) => language.marks.has(ch))) marked += 1
  }
  const byWords = strong || hits >= 2
  return { language, score: hits + marked, byWords, claims: byWords || marked > 0 }
}

/** `open`: the text itself does not settle it, so the AI may know better. */
interface Reading { kind: InputKind; open?: boolean }

function classifyLatin(text: string, native: KnownLanguage | undefined, nativeMayBeLatin: boolean): Reading {
  const words = text.toLowerCase().replace(/’/g, "'").match(/[\p{Script=Latin}\p{M}]+(?:'[\p{Script=Latin}\p{M}]+)*/gu) ?? []
  // Once each: "la-la land" and "per person, per night" prove nothing by repetition.
  const tokens = [...new Set(words)]
    .map((t) => (!native?.lender && ENGLISH_LOANWORDS.has(t) ? t.normalize('NFD').replace(/\p{M}/gu, '') : t))
  const english = tokens.reduce((n, t) => n + (ENGLISH_WORDS.has(t) ? 1 : SHARED_ENGLISH_WORDS.has(t) ? 0.5 : 0), 0)
  const accented = tokens.filter((t) => accentsOf(t).length > 0).length
  const scores = LATIN_LANGUAGES.map((language) => scoreLatin(tokens, language)).filter((s) => s.claims)
  const best = Math.max(0, ...scores.map((s) => s.score))

  // "I went to the café" has more English in it than anything else.
  if (english >= 1 && english >= Math.max(best, accented)) return { kind: 'english' }
  if (english >= Math.max(best, accented)) return { kind: 'english', open: true }
  if (!nativeMayBeLatin) return { kind: 'foreign' }
  // A tie goes to the learner's own language: neighbours share many words.
  if (native) {
    const own = scores.find((s) => s.language.name === native.name)
    return { kind: own && own.score >= best ? 'native' : 'foreign' }
  }
  // A language we know nothing about: theirs, unless its words say it is another one.
  return { kind: scores.some((s) => s.byWords) ? 'foreign' : 'native' }
}

const writesOnlyHan = (language: KnownLanguage) => language.scripts.every((s) => s === 'Han')

/** Chinese characters, for a learner whose language is written with them. */
function classifyHan(text: string, native: KnownLanguage): Reading {
  const japanese = native.name === 'Japanese'
  if (!japanese && !writesOnlyHan(native)) return { kind: 'native' }
  const origin = hanOrigin(text)
  if (!origin) return { kind: 'native', open: true }
  return { kind: (origin === 'Japanese') === japanese ? 'native' : 'foreign' }
}

function nativeLanguageOf(spec: NativeLanguageSpec): KnownLanguage | undefined {
  const native = spec.isEnglish ? undefined : findRelatedLanguage(spec.name)
  return native && native.builtin !== 'en' ? native : undefined
}

function readText(text: string, spec: NativeLanguageSpec): Reading {
  const input = text.normalize('NFC')
  const script = scriptOf(input)
  if (!script) return { kind: 'none' }

  const known = nativeLanguageOf(spec)
  // A name we do not know, written in its own alphabet, still tells us the alphabet.
  const nameScript = spec.isEnglish || known ? null : scriptOf(spec.name)
  const nameTellsScript = nameScript !== null && nameScript !== 'Latin' && !EAST_ASIAN.has(nameScript)

  if (script === 'Latin') {
    const mayBeLatin = !spec.isEnglish && (known ? known.scripts.includes('Latin') : !nameTellsScript)
    return classifyLatin(input, known, mayBeLatin)
  }
  if (spec.isEnglish) return { kind: 'foreign' }
  if (known) {
    if (!known.scripts.includes(script)) return { kind: 'foreign' }
    return script === 'Han' ? classifyHan(input, known) : { kind: 'native' }
  }
  if (nameTellsScript) return { kind: script === nameScript ? 'native' : 'foreign' }
  return { kind: KNOWN_LANGUAGES.some((l) => l.scripts.includes(script) && script !== 'Other') ? 'foreign' : 'native' }
}

/**
 * Which of the learner's languages `text` is in. `spec` is the active native language.
 * The text decides; where it does not, what the AI was certain about; and only then
 * the native language (or English, for Latin letters).
 */
export function classifyInput(text: string, spec: NativeLanguageSpec): InputKind {
  const { kind, open } = readText(text, spec)
  const learned = open ? learnedLanguage(text) : undefined
  if (!learned) return kind

  const language = findRelatedLanguage(learned)
  if (language?.builtin === 'en') return 'english'
  if (spec.isEnglish) return 'foreign'
  const native = nativeLanguageOf(spec)
  // Neither name is in the table: nothing says they differ.
  if (!native) return language ? 'foreign' : 'native'
  if (!language) return 'foreign'
  return language === native || (writesOnlyHan(language) && writesOnlyHan(native)) ? 'native' : 'foreign'
}

/** True when only the AI can tell the language, and it has not yet. */
export function needsLanguageCheck(text: string, spec: NativeLanguageSpec): boolean {
  return Boolean(readText(text, spec).open) && !learnedLanguage(text)
}

/** The language the AI names for `text`, or undefined unless it names exactly one that fits. */
export function parseInputLanguage(text: string, raw: unknown): string | undefined {
  const name = cleanLanguageName(raw).replace(/[.。]+$/, '')
  if (!name || /[,/、]|\b(?:or|and|unsure|unknown|uncertain|unclear|none|mixed|both|either)\b/i.test(name)) return undefined
  const language = findKnownLanguage(name)
  if (scriptOf(text) === 'Han' && !language?.scripts.includes('Han')) return undefined
  return language?.name ?? name
}

const PROMPT_CODES: Record<string, string> = { Chinese: 'zh', Cantonese: 'zh', Japanese: 'ja', Korean: 'ko' }

/** The input language as the prompt builders know it: 'en', the native code, or another language. */
export function promptInputLanguage(text: string, spec: NativeLanguageSpec): string {
  const kind = classifyInput(text, spec)
  if (kind === 'english') return 'en'
  if (kind === 'native') return spec.code
  // Chinese characters and romanised words do not show it: 駅 is Japanese, "arigatou" too.
  const { open } = readText(text, spec)
  const named = (scriptOf(text) === 'Han' && hanOrigin(text)) || (open && learnedLanguage(text))
  if (named && PROMPT_CODES[named]) return PROMPT_CODES[named]
  const detected = detectLanguage(text)
  return detected === 'ja' || detected === 'ko' || detected === 'zh' ? detected : 'other'
}

/** Input that asks for the English word, instead of being explained itself. */
export function isReverseLookup(text: string, spec: NativeLanguageSpec): boolean {
  return promptInputLanguage(text, spec) === spec.reverseInput.code
}
