import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { normalizeQuery } from '../utils/text'
import { learnedLanguage, useInputLanguageStore } from './inputLanguageStore'
import type { CognitiveMode, LearningDirection, LearningRoute } from '../types'

const HISTORY_LIMIT = 100

export type AiMode = 'analyze' | 'full' | 'phrase' | null

export interface HistoryEntry {
  word: string
  /** AI Lookup 轨：analyze / full / phrase */
  lookupAiMode: AiMode
  /** Pure Core 轨：full / phrase（Core 不做 analyze） */
  coreAiMode: AiMode
  /** IN / OUT of the latest lookup. Absent for other languages and on entries saved before it was recorded. */
  direction?: LearningDirection
  /** What the AI recognised, for text that does not show its own language. */
  language?: string
}

interface HistoryStore {
  words: HistoryEntry[]
  /** `direction`: omit when only revisiting (the stored tag is kept); null = no tag, and removes one. */
  add: (word: string, aiMode?: AiMode, cognitive?: CognitiveMode, direction?: LearningDirection | null) => void
  /** `direction` is used only if the entry has to be created; an existing one is never retagged. */
  upgrade: (word: string, aiMode: AiMode, cognitive?: CognitiveMode, direction?: LearningDirection | null) => void
  /** The AI recognised the language: remember it, and set the tag it decides (null = the user's choice stands). */
  learnLanguage: (word: string, language: string, lock: Exclude<LearningRoute, 'in'> | null) => void
  remove: (word: string) => void
  clear: () => void
}

function emptyEntry(word: string): HistoryEntry {
  return { word, lookupAiMode: null, coreAiMode: null }
}

function migrateEntry(raw: unknown): HistoryEntry | null {
  if (typeof raw === 'string') {
    const word = normalizeQuery(raw)
    return word ? emptyEntry(word) : null
  }
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const word = normalizeQuery(String(obj.word ?? ''))
  if (!word) return null

  const lookupAiMode = (obj.lookupAiMode as AiMode | undefined)
    ?? (obj.aiMode as AiMode | undefined)
    ?? null
  const coreAiMode = (obj.coreAiMode as AiMode | undefined) ?? null
  const entry: HistoryEntry = { word, lookupAiMode, coreAiMode }
  if (obj.direction === 'in' || obj.direction === 'out') entry.direction = obj.direction
  if (typeof obj.language === 'string' && obj.language) entry.language = obj.language
  return entry
}

export const useHistoryStore = create<HistoryStore>()(
  persist(
    (set, get) => ({
      words: [],
      add: (word, aiMode = null, cognitive = 'lookup', direction) => {
        const normalized = normalizeQuery(word)
        if (!normalized) return
        const existing = get().words.find((e) => normalizeQuery(e.word) === normalized)
        const filtered = get().words.filter((e) => normalizeQuery(e.word) !== normalized)
        const base = existing ?? emptyEntry(normalized)
        const newEntry: HistoryEntry = {
          ...base,
          word: normalized,
          lookupAiMode: cognitive === 'lookup'
            ? (aiMode ?? base.lookupAiMode)
            : base.lookupAiMode,
          coreAiMode: cognitive === 'core'
            ? (aiMode ?? base.coreAiMode)
            : base.coreAiMode,
        }
        if (direction) newEntry.direction = direction
        else if (direction === null) delete newEntry.direction
        const language = learnedLanguage(normalized)
        if (language) newEntry.language = language
        // Plain Instant add (aiMode null) just bumps to front: the track flags above stay as they were.
        set({ words: [newEntry, ...filtered].slice(0, HISTORY_LIMIT) })
      },
      upgrade: (word, aiMode, cognitive = 'lookup', direction) => {
        const normalized = normalizeQuery(word)
        if (!normalized) return
        const exists = get().words.some((e) => normalizeQuery(e.word) === normalized)
        if (!exists) {
          get().add(word, aiMode, cognitive, direction)
          return
        }
        set({
          words: get().words.map((e) => {
            if (normalizeQuery(e.word) !== normalized) return e
            if (cognitive === 'core') {
              return { ...e, coreAiMode: aiMode }
            }
            return { ...e, lookupAiMode: aiMode }
          }),
        })
      },
      learnLanguage: (word, language, lock) => {
        const normalized = normalizeQuery(word)
        set({
          words: get().words.map((e) => {
            if (normalizeQuery(e.word) !== normalized) return e
            const { direction, ...rest } = e
            const kept = lock === null ? direction : lock === 'out' ? lock : undefined
            return { ...rest, ...(kept && { direction: kept }), language }
          }),
        })
      },
      remove: (word) => {
        const normalized = normalizeQuery(word)
        if (!normalized) return
        set({ words: get().words.filter((e) => normalizeQuery(e.word) !== normalized) })
      },
      clear: () => set({ words: [] }),
    }),
    {
      name: 'lexicon-history',
      onRehydrateStorage: () => (state) => {
        if (!state) return
        state.words = (state.words as unknown[])
          .map(migrateEntry)
          .filter((e): e is HistoryEntry => e !== null)
        for (const e of state.words) {
          if (e.language) useInputLanguageStore.getState().learn(e.word, e.language)
        }
      },
    }
  )
)
