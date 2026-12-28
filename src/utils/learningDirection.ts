import {
  resolveNativeLanguage,
  type DictionaryRoutingSettings,
  type MainDictionary,
} from '../services/dictionaryContext'
import type { LearningDirection, LearningRoute } from '../types'
import { classifyInput } from './inputLanguage'

type LearningDictionarySource = MainDictionary | DictionaryRoutingSettings

function asRoutingSettings(source: LearningDictionarySource): DictionaryRoutingSettings {
  return typeof source === 'string'
    ? {
        mainDictionary: source,
        customNativeLanguage: '',
        monolingualWord: false,
        monolingualPhrase: false,
        monolingualSentence: false,
      }
    : source
}

/**
 * The route the typed language decides on its own, or null when the user chooses
 * (English, or nothing typed): the native language is always an OUT expression need,
 * and any other language is not something this app teaches.
 */
export function directionLock(query: string, source: LearningDictionarySource): 'out' | 'irrelevant' | null {
  const trimmed = query.trim()
  if (!trimmed) return null
  const kind = classifyInput(trimmed, resolveNativeLanguage(trimmed, asRoutingSettings(source)))
  return kind === 'english' ? null : kind === 'native' ? 'out' : 'irrelevant'
}

export function resolveLearningRoute(
  query: string,
  selectedDirection: LearningDirection,
  dictionarySource: LearningDictionarySource,
): LearningRoute {
  if (!query.trim()) return 'irrelevant'
  return directionLock(query, dictionarySource) ?? selectedDirection
}

/** The route of a lookup already submitted, once its language may have become clearer. */
export function settledRoute(query: string, submitted: LearningRoute, source: LearningDictionarySource): LearningRoute {
  return directionLock(query, source) ?? submitted
}

/** The IN / OUT tag a lookup leaves in history; null = none, and an older one is removed. */
export function historyTag(route: LearningRoute): LearningDirection | null {
  return route === 'irrelevant' ? null : route
}
