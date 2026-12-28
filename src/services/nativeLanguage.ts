/**
 * Learner native-language registry — the ONLY place that knows per-language prompt facts.
 *
 * Which language is active is decided once by `resolveDictionaryContext`
 * (per-query-type monolingual switch > main dictionary). Every prompt builder then
 * receives that `ExplanationLanguage` code, looks it up here, and interpolates
 * `spec.name` into language-neutral English templates. No builder may branch on
 * "is it Chinese / Vietnamese" itself, so switching dictionaries or monolingual mode
 * can never leave another language's wording behind.
 *
 * Adding a language with a dictionary = add one entry here (+ its mapping in
 * dictionaryContext). Languages without one are typed by the user ("Other language") and
 * get the same kind of spec from their name.
 */

import { cleanLanguageName, findKnownLanguage, findRelatedLanguage } from './languageNames'

/** A native language typed by the user; it has no dictionary file. */
export type CustomLanguageCode = `custom:${string}`
export type ExplanationLanguage = 'zh' | 'vi' | 'en' | CustomLanguageCode
export type DictionaryTarget = 'enzh' | 'envi' | 'enen'

export interface NativeLanguageSpec {
  code: ExplanationLanguage
  /** English name interpolated into prompts: "write it in ${name}". */
  name: string
  /** Extra script/variant note appended to the language contract. */
  writingNote?: string
  /** Who the learner is, for role intros: "for ${audience}". */
  audience: string
  /** English-English mode: explanations are in English itself. */
  isEnglish: boolean
  /** Label for learner-language interference in unnaturalMindModel / profile prompts. */
  transferLabel: string
  /** Non-English language whose input counts as an OUT expression need; null for English-English. */
  supportLanguage: Exclude<ExplanationLanguage, 'en'> | null
  /** Null when no dictionary file exists: every lookup goes to the AI. */
  dictionaryTarget: DictionaryTarget | null
  /** Input in this language asks for the English word instead of being explained itself. */
  reverseInput: { code: ExplanationLanguage; name: string }
  /** Marks this language's side of a dictionary sense line. */
  senseLabel: string
  /** Written in the same letters as English, so a single word can be either. */
  sharesEnglishAlphabet?: boolean
  /** Mnemonic "story" hook that only works in the learner's own language. */
  soundAlikeHint: string
}

export const NATIVE_LANGUAGES: Record<'zh' | 'vi' | 'en', NativeLanguageSpec> = {
  zh: {
    code: 'zh',
    name: 'Chinese',
    writingNote: 'Simplified Chinese characters',
    audience: 'Chinese native speakers learning English',
    isEnglish: false,
    transferLabel: 'Chinese-to-English transfer',
    supportLanguage: 'zh',
    dictionaryTarget: 'enzh',
    reverseInput: { code: 'zh', name: 'Chinese' },
    senseLabel: 'ZH',
    soundAlikeHint: 'Chinese homophones (e.g. pest -> 拍死它)',
  },
  vi: {
    code: 'vi',
    name: 'Vietnamese',
    audience: 'Vietnamese native speakers learning English',
    sharesEnglishAlphabet: true,
    isEnglish: false,
    transferLabel: 'Vietnamese-to-English transfer',
    supportLanguage: 'vi',
    dictionaryTarget: 'envi',
    reverseInput: { code: 'vi', name: 'Vietnamese' },
    senseLabel: 'VI',
    soundAlikeHint: 'Vietnamese sound-alike words or phrases',
  },
  en: {
    code: 'en',
    name: 'English',
    audience: 'learners who prefer English-only (monolingual) explanations',
    isEnglish: true,
    transferLabel: 'source-language transfer',
    supportLanguage: null,
    dictionaryTarget: 'enen',
    reverseInput: { code: 'zh', name: 'Chinese' },
    senseLabel: 'EN',
    soundAlikeHint: 'English wordplay, rhymes, puns or spelling tricks (e.g. "hear" has "ear")',
  },
}

function isCustomLanguage(code: ExplanationLanguage): code is CustomLanguageCode {
  return code.startsWith('custom:')
}

function customLanguageSpec(code: CustomLanguageCode): NativeLanguageSpec {
  const name = code.slice('custom:'.length)
  const related = findRelatedLanguage(name)
  return {
    code,
    name,
    audience: `${name} native speakers learning English`,
    isEnglish: false,
    transferLabel: `${name}-to-English transfer`,
    supportLanguage: code,
    dictionaryTarget: null,
    reverseInput: { code, name },
    senseLabel: name,
    sharesEnglishAlphabet: related ? related.scripts.includes('Latin') : /\p{Script=Latin}/u.test(name),
    soundAlikeHint: `${name} sound-alike words or phrases`,
  }
}

export function getNativeLanguage(code: ExplanationLanguage | undefined): NativeLanguageSpec {
  const language = code ?? 'zh'
  return isCustomLanguage(language) ? customLanguageSpec(language) : NATIVE_LANGUAGES[language] ?? NATIVE_LANGUAGES.zh
}

/**
 * The language a user typed as their own, in any spelling. One that has a built-in
 * dictionary resolves to it; null when nothing usable was typed.
 */
export function resolveCustomLanguage(raw: unknown): ExplanationLanguage | null {
  const name = cleanLanguageName(raw)
  if (!/\p{L}/u.test(name)) return null
  const known = findKnownLanguage(name)
  return known?.builtin ?? `custom:${known?.name ?? name}`
}

const INPUT_LANGUAGE_NAMES: Record<string, string> = { en: 'English', zh: 'Chinese', ja: 'Japanese', ko: 'Korean' }

/** Name of the typed language for the user message, or undefined when it is not known. */
export function inputLanguageName(spec: NativeLanguageSpec, inputLang: string): string | undefined {
  return inputLang === spec.code ? spec.name : INPUT_LANGUAGE_NAMES[inputLang]
}

/** Bare ASCII quotes inside JSON string values break parsing (seen with DeepSeek Flash). */
const JSON_QUOTE_RULE = `\n- In JSON output, never put a bare ASCII double quote (") inside a string value. To quote words inside text, use “ ” or 「 」, or escape it as \\".`

/**
 * The one hard language rule every learner-facing prompt ends with. Placed last so it
 * wins over any wording above (schema descriptions, input-direction notes, profile).
 */
export function buildNativeLanguageContract(spec: NativeLanguageSpec): string {
  if (spec.isEnglish) {
    return `

LEARNER LANGUAGE CONTRACT (overrides any conflicting wording above):
- ALL output text must be in English only. No Chinese, Vietnamese or other non-English text in explanations.
- Use clear, learner-friendly English (CEFR B1–B2 level max) in explanations. Do not assume any second-language transfer.${JSON_QUOTE_RULE}`
  }
  const variant = spec.writingNote ? ` (${spec.writingNote})` : ''
  return `

LEARNER LANGUAGE CONTRACT (overrides any conflicting wording above):
- The learner's native language is ${spec.name}. ALL learner-facing explanatory text — glosses, translations, notes, reasons, correction explanations, scene labels and descriptions, stories, feedback — MUST be written in ${spec.name}${variant}.
- Keep English ONLY for: the English headword/expression itself, quoted English spans (e.g. both sides of "original -> corrected"), English example sentences, and fixed enum/keyword values from the schema.
- In JSON output, keys never change. A key named "zh" is a legacy name: fill it with ${spec.name}.${JSON_QUOTE_RULE}`
}

/** Same, inside a prompt's "Given an … word" line. */
export function promptInputLabel(spec: NativeLanguageSpec, inputLang: string): string {
  if (inputLang === spec.code && !spec.dictionaryTarget) return spec.name
  return inputLang === 'zh' ? 'foreign language' : INPUT_LANGUAGE_NAMES[inputLang] ?? 'foreign language'
}

/** How the learner's input relates to their native language — one line, language-agnostic. */
export function buildInputDirectionRule(spec: NativeLanguageSpec, inputLang: string): string {
  if (spec.isEnglish) return ''
  if (inputLang === spec.code) {
    return `- ${spec.name} input (the learner's native language): produce the most natural English equivalent or expression, then explain it in ${spec.name}.`
  }
  if (inputLang === 'en') {
    const ambiguous = spec.sharesEnglishAlphabet
      ? ` The input may actually be ${spec.name}, which uses the same letters: if it is clearly ${spec.name} and not an English word or expression, give the most natural English equivalent as correctForm and explain that instead.`
      : ''
    return `- English input: explain and translate it in ${spec.name}.${ambiguous}`
  }
  return `- Input in another language: translate it into ${spec.name} and write all explanatory text in ${spec.name}. Keep the original term only where it identifies the expression itself.`
}

/** Description for legacy `examples[].zh`. */
export function exampleGlossDesc(spec: NativeLanguageSpec): string {
  return spec.isEnglish ? 'English meaning / explanation' : `${spec.name} translation`
}
