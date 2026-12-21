import { useHistoryStore } from '../stores/historyStore'
import { useSearchStore } from '../stores/searchStore'
import { findHistoryEntry } from './historyTrack'
import type { LearningDirection } from '../types'

/**
 * The IN / OUT direction a lookup must use. Call before the first await of a search,
 * so a later press of the button cannot change the query already submitted.
 *
 * - From history: the direction stored with that entry. The button shows it, but the
 *   user's own choice is kept aside and returns once they move on. Entries saved
 *   before directions were recorded use the user's own choice.
 * - Anything else: what the button shows, after ending a replay of a different entry.
 */
export function resolveSubmitDirection(word: string, fromHistory = false): LearningDirection {
  const search = useSearchStore.getState()
  if (fromHistory) {
    const entry = findHistoryEntry(useHistoryStore.getState().words, word)
    search.openHistoryDirection(word, entry?.direction)
  } else {
    search.leaveHistoryDirection(word)
  }
  return useSearchStore.getState().learningDirection
}
