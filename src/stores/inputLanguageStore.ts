import { create } from 'zustand'
import { normalizeQuery } from '../utils/text'

/**
 * Languages the AI was certain about, for texts that do not show it themselves.
 * Not persisted here: the history entry keeps its own, so deleting it forgets both.
 */
interface InputLanguageStore {
  languages: Record<string, string>
  learn: (query: string, language: string) => void
}

export const useInputLanguageStore = create<InputLanguageStore>()((set) => ({
  languages: {},
  learn: (query, language) => set((s) => ({ languages: { ...s.languages, [normalizeQuery(query)]: language } })),
}))

export function learnedLanguage(query: string): string | undefined {
  const language: unknown = useInputLanguageStore.getState().languages[normalizeQuery(query)]
  // Looking up "constructor" must not find Object's own.
  return typeof language === 'string' ? language : undefined
}

const checks = new Map<string, Promise<void>>()

/** Register a request that will tell the language of `query`. */
export function trackLanguageCheck(query: string, request: Promise<unknown>): void {
  const key = normalizeQuery(query)
  const check: Promise<void> = request.then(() => {}, () => {}).then(() => {
    if (checks.get(key) === check) checks.delete(key)
  })
  checks.set(key, check)
}

/** Run `action` once the language of `query` is settled: now, unless a check is running. */
export function afterLanguageCheck(query: string, action: () => void): void {
  const check = checks.get(normalizeQuery(query))
  if (check) void check.then(action)
  else action()
}
