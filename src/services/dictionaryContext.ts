import { detectQueryType } from '../stores/searchStore'
import type { QueryType } from '../types'
import {
  getNativeLanguage,
  resolveCustomLanguage,
  type DictionaryTarget,
  type ExplanationLanguage,
  type NativeLanguageSpec,
} from './nativeLanguage'

/** `other` = no dictionary file; the native language is the one the user typed. */
export type MainDictionary = 'en-zh' | 'en-vi' | 'en-en' | 'other'
export type { DictionaryTarget, ExplanationLanguage }

const MAIN_DICTIONARY_LANGUAGE: Record<Exclude<MainDictionary, 'other'>, ExplanationLanguage> = {
  'en-zh': 'zh',
  'en-vi': 'vi',
  'en-en': 'en',
}

export function isMainDictionary(value: unknown): value is MainDictionary {
  return value === 'other' || Object.keys(MAIN_DICTIONARY_LANGUAGE).includes(String(value))
}

function mainLanguage({ mainDictionary, customNativeLanguage }: DictionaryRoutingSettings): ExplanationLanguage {
  // Nothing typed yet: English explanations are the only ones certain to be readable.
  if (mainDictionary === 'other') return resolveCustomLanguage(customNativeLanguage) ?? 'en'
  return MAIN_DICTIONARY_LANGUAGE[mainDictionary] ?? 'zh'
}

export interface DictionaryRoutingSettings {
  mainDictionary: MainDictionary
  /** Used only while mainDictionary is `other`. */
  customNativeLanguage: string
  monolingualWord: boolean
  monolingualPhrase: boolean
  monolingualSentence: boolean
}

export interface DictionaryContext {
  queryType: QueryType
  dictionaryTarget: DictionaryTarget | null
  explanationLanguage: ExplanationLanguage
  isMonolingual: boolean
}

export interface LearnerLanguagePolicy {
  nativeLanguage: ExplanationLanguage
  /** Non-English language whose input is an OUT expression need. English-English has none. */
  supportLanguage: Exclude<ExplanationLanguage, 'en'> | null
  profileLanguage: ExplanationLanguage
  dictionaryTarget: DictionaryTarget | null
  isMonolingual: boolean
}

/** One routing decision shared by local dictionaries and AI prompts. */
export function resolveDictionaryContext(
  queryText: string,
  settings: DictionaryRoutingSettings,
): DictionaryContext {
  const queryType = detectQueryType(queryText)
  const monolingualOverride = queryType === 'sentence'
    ? settings.monolingualSentence
    : queryType === 'phrase'
      ? settings.monolingualPhrase
      : settings.monolingualWord
  // Monolingual switch beats the main dictionary.
  const language = monolingualOverride ? 'en' : mainLanguage(settings)
  const spec = getNativeLanguage(language)

  return {
    queryType,
    dictionaryTarget: spec.dictionaryTarget,
    explanationLanguage: spec.code,
    isMonolingual: spec.isEnglish,
  }
}

/** The learner's native language for this query — what every AI prompt must write in. */
export function resolveNativeLanguage(
  queryText: string,
  settings: DictionaryRoutingSettings,
): NativeLanguageSpec {
  return getNativeLanguage(resolveDictionaryContext(queryText, settings).explanationLanguage)
}

/** Learner-language policy for a known language lane (e.g. a stored profile event). */
export function learnerLanguagePolicyFor(language: ExplanationLanguage): LearnerLanguagePolicy {
  const spec = getNativeLanguage(language)
  return {
    nativeLanguage: spec.code,
    supportLanguage: spec.supportLanguage,
    profileLanguage: spec.code,
    dictionaryTarget: spec.dictionaryTarget,
    isMonolingual: spec.isEnglish,
  }
}

/**
 * One source of truth for the learner identity implied by the dictionary that is
 * actually active for this query (including per-query-type monolingual overrides).
 */
export function resolveLearnerLanguagePolicy(
  queryText: string,
  settings: DictionaryRoutingSettings,
): LearnerLanguagePolicy {
  return learnerLanguagePolicyFor(resolveDictionaryContext(queryText, settings).explanationLanguage)
}
