import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { normalizeQuery } from '../utils/text'
import type { CognitiveMode, LearningDirection } from '../types'

const HISTORY_LIMIT = 100

export type AiMode = 'analyze' | 'full' | 'phrase' | null

export interface HistoryEntry {
  word: string
  /** AI Lookup 轨：analyze / full / phrase */
  lookupAiMode: AiMode
  /** Pure Core 轨：full / phrase（Core 不做 analyze） */
  coreAiMode: AiMode
  /** IN / OUT used by the latest lookup. Absent on entries saved before it was recorded. */
  direction?: LearningDirection
}

interface HistoryStore {
  words: HistoryEntry[]
  /** Omit `direction` when only revisiting an entry: its stored direction is kept. */
  add: (word: string, aiMode?: AiMode, cognitive?: CognitiveMode, direction?: LearningDirection) => void
  /** `direction` is used only if the entry has to be created; an existing one is never retagged. */
  upgrade: (word: string, aiMode: AiMode, cognitive?: CognitiveMode, direction?: LearningDirection) => void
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
      },
    }
  )
)
