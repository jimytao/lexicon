import { useEffect, useCallback, useRef } from 'react'
import { useSearchStore, detectQueryType } from '../stores/searchStore'
import { useResultStore } from '../stores/resultStore'
import { useSettingsStore } from '../stores/settingsStore'
import { useHistoryStore } from '../stores/historyStore'
import { db } from '../services/db'
import { normalizeQuery } from '../utils/text'
import type { LearningDirection } from '../types'

export function useSearch() {
  const { query, setQuery, setSuggestions, mode, setMode } = useSearchStore()
  const { setWordResult, setRelatedPhrases } = useResultStore()
  const { add: addToHistory } = useHistoryStore()
  const skipNextSuggestRef = useRef<string | null>(null)
  const suggestRequestIdRef = useRef(0)

  useEffect(() => {
    const currentQuery = normalizeQuery(query)
    if (currentQuery.length < 1) {
      skipNextSuggestRef.current = null
      setSuggestions([])
      return
    }

    const submittedQuery = skipNextSuggestRef.current
    skipNextSuggestRef.current = null
    if (submittedQuery === currentQuery) return

    const requestId = ++suggestRequestIdRef.current
    const timer = setTimeout(async () => {
      const results = await db.suggest(currentQuery)
      if (requestId === suggestRequestIdRef.current) {
        setSuggestions(results)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [query, setSuggestions])

  /** `direction` tags the history entry (null = no tag); omit it when reopening one, so its tag is kept. */
  const selectWord = useCallback(async (word: string, direction?: LearningDirection | null) => {
    skipNextSuggestRef.current = normalizeQuery(word)
    const queryType = detectQueryType(word)

    // Optimistic history write: make latest searched word visible immediately,
    // then branch-specific writes can upgrade aiMode when needed.
    // Read at call time, like App does: a value captured at render can be out of date.
    if (useSettingsStore.getState().historyEnabled) addToHistory(word, null, 'lookup', direction)

    if (queryType === 'sentence') {
      // Sentence → always AI phrase query, no db lookup
      // Note: setWordResult(null) is intentionally NOT called here.
      // It is called in handleWordSelect (App.tsx) in the same synchronous
      // block as setSearchSource to avoid an intermediate blank render.
      // History track (lookup/core) is upgraded in App after preferred mode is chosen.
      setRelatedPhrases([])
      setSuggestions([])
      setQuery(word)
      return { result: null, mode: 'ai' as const, queryType }
    }

    if (queryType === 'phrase') {
      // Phrase → try db first, fallback to AI
      const [result, phrases] = await Promise.all([
        db.lookup(word),
        db.getRelatedPhrases(word),
      ])
      if (result) {
        setWordResult(result)
        setRelatedPhrases(phrases)
        setSuggestions([])
        setQuery(word)
        return { result, mode, queryType }
      }
      // No db result → AI phrase query
      // Note: setWordResult(null) moved to App.tsx handleWordSelect for batching.
      setRelatedPhrases([])
      setSuggestions([])
      setQuery(word)
      return { result: null, mode: 'ai' as const, queryType }
    }

    // Word type
    const [result, phrases] = await Promise.all([
      db.lookup(word),
      db.getRelatedPhrases(word),
    ])

    if (result) {
      setWordResult(result)
      setRelatedPhrases(phrases)
      setSuggestions([])
      setQuery(word)
      return { result, mode, queryType }
    }

    // Word not in db → AI full lookup
    // Note: setWordResult(null) moved to App.tsx handleWordSelect for batching.
    setRelatedPhrases([])
    setSuggestions([])
    setQuery(word)
    return { result: null, mode: 'ai' as const, queryType }
  }, [mode, addToHistory, setWordResult, setRelatedPhrases, setSuggestions, setQuery, setMode])

  return { query, setQuery, selectWord }
}
