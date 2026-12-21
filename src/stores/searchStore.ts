import { create } from 'zustand'
import { normalizeQuery } from '../utils/text'
import type { Mode, QueryType, SuggestItem, Language, LearningDirection } from '../types'

export function detectLanguage(input: string): Language {
  const trimmed = input.trim()
  if (!trimmed) return 'en'

  // Vietnamese must be checked before the generic Latin/English branch.
  if (/[ăâđêôơưĂÂĐÊÔƠƯàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/.test(trimmed)) return 'vi'
  
  // Korean: Hangul
  if (/[\uAC00-\uD7AF]/.test(trimmed)) return 'ko'
  
  // Japanese: Hiragana, Katakana
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(trimmed)) return 'ja'
  
  // Chinese: CJK Unified Ideographs
  // Note: Japanese also uses Kanji, so we check for Kana first.
  if (/[\u4e00-\u9fa5]/.test(trimmed)) return 'zh'
  
  // English: Latin letters
  if (/[a-zA-Z]/.test(trimmed)) return 'en'
  
  return 'other'
}

export function detectQueryType(input: string): QueryType {
  const trimmed = input.trim()
  const lang = detectLanguage(trimmed)
  
  if (lang === 'zh' || lang === 'ja' || lang === 'ko') {
    if (trimmed.length >= 10) return 'sentence'
    if (trimmed.length >= 4) return 'phrase'
    return 'word'
  }

  if (/[.?!,]/.test(trimmed) || trimmed.split(/\s+/).length >= 5) return 'sentence'
  if (trimmed.includes(' ')) return 'phrase'
  return 'word'
}

function getInitialMode(): Mode {
  try {
    const stored = localStorage.getItem('lexicon-settings')
    if (stored) {
      const parsed = JSON.parse(stored)
      return parsed.state?.defaultSearchMode || 'instant'
    }
  } catch (e) {
    console.error('Failed to parse initial mode:', e)
  }
  return 'instant'
}

function getInitialLearningDirection(): LearningDirection {
  try {
    const stored = localStorage.getItem('lexicon-settings')
    if (stored) {
      const parsed = JSON.parse(stored)
      return parsed.state?.defaultLearningDirection === 'out' ? 'out' : 'in'
    }
  } catch (e) {
    console.error('Failed to parse initial learning direction:', e)
  }
  return 'in'
}

interface SearchStore {
  query: string
  queryType: QueryType
  suggestions: SuggestItem[]
  mode: Mode
  /** What the IN / OUT button shows, and what the next lookup uses. */
  learningDirection: LearningDirection
  /** Set while a history entry's own direction is shown; `returnTo` is the user's choice. */
  historyReplay: { word: string; returnTo: LearningDirection } | null
  setQuery: (q: string) => void
  setQueryType: (t: QueryType) => void
  setMode: (m: Mode) => void
  /** The user's own choice (button or settings). Ends any history replay. */
  setLearningDirection: (direction: LearningDirection) => void
  /** Show the direction stored with a history entry; untagged entries use the user's choice. */
  openHistoryDirection: (word: string, stored?: LearningDirection) => void
  /** Give the button back to the user, unless `nextQuery` is still the opened entry. */
  leaveHistoryDirection: (nextQuery: string) => void
  setSuggestions: (s: SuggestItem[]) => void
  clear: () => void
}

export const useSearchStore = create<SearchStore>((set, get) => ({
  query: '',
  queryType: 'word',
  suggestions: [],
  mode: getInitialMode(),
  learningDirection: getInitialLearningDirection(),
  historyReplay: null,
  setQuery: (query) => {
    get().leaveHistoryDirection(query)
    set({ query, queryType: detectQueryType(query) })
  },
  setQueryType: (queryType) => set({ queryType }),
  setMode: (mode) => set({ mode }),
  setLearningDirection: (learningDirection) => set({ learningDirection, historyReplay: null }),
  openHistoryDirection: (word, stored) => set((s) => {
    const returnTo = s.historyReplay?.returnTo ?? s.learningDirection
    if (!stored) return { learningDirection: returnTo, historyReplay: null }
    return { learningDirection: stored, historyReplay: { word: normalizeQuery(word), returnTo } }
  }),
  leaveHistoryDirection: (nextQuery) => {
    const replay = get().historyReplay
    if (!replay || replay.word === normalizeQuery(nextQuery)) return
    set({ learningDirection: replay.returnTo, historyReplay: null })
  },
  setSuggestions: (suggestions) => set({ suggestions }),
  clear: () => {
    get().leaveHistoryDirection('')
    set({ query: '', queryType: 'word', suggestions: [] })
  },
}))
