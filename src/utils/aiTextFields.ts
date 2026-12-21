/**
 * The AI is asked for plain text in a few header fields but sometimes leaves one
 * out, sends null, or sends a list. Pages call string methods on them, so they
 * are tidied before use (lexicon-docs/13 part 3).
 */

/** Text as is, a number as text, anything else empty. */
export function plainText(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (Array.isArray(value)) return value.filter((v) => typeof v === 'string' && v.trim()).join(' ')
  return ''
}

/** Part of speech in the usual "noun/verb" form; a list is joined with "/". */
export function posText(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string' && v.trim() !== '').join('/')
  return ''
}

const POS_SEPARATORS = new Set(['/', ';', ',', '|', '／', '；', '，', '、'])
const OPEN_BRACKETS = new Set(['(', '[', '（', '【'])
const CLOSE_BRACKETS = new Set([')', ']', '）', '】'])

/**
 * Part of speech as separate labels: "noun; verb (slang)" → ["noun", "verb (slang)"].
 * Separators inside brackets are kept; blanks and repeats (any case) are dropped.
 */
export function posLabels(value: unknown): string[] {
  const parts: string[] = []
  const items = Array.isArray(value) ? value : [value]
  for (const item of items) {
    if (typeof item !== 'string') continue
    let depth = 0
    let current = ''
    for (const ch of item) {
      if (OPEN_BRACKETS.has(ch)) depth++
      else if (CLOSE_BRACKETS.has(ch) && depth > 0) depth--
      if (depth === 0 && POS_SEPARATORS.has(ch)) {
        parts.push(current)
        current = ''
      } else {
        current += ch
      }
    }
    parts.push(current)
  }
  const seen = new Set<string>()
  const labels: string[] = []
  for (const part of parts) {
    const label = part.trim()
    const key = label.toLowerCase()
    if (!label || seen.has(key)) continue
    seen.add(key)
    labels.push(label)
  }
  return labels
}

const POS_COLOR_ALIASES: Record<string, string> = { adjective: 'adj', adverb: 'adv', n: 'noun', v: 'verb' }

/** Which colour a label takes: its leading English word, lower case ("verb (slang)" → "verb"). */
export function posColorKey(label: string): string {
  const word = /^[a-z]+/i.exec(label.trim())?.[0].toLowerCase() ?? ''
  return POS_COLOR_ALIASES[word] ?? word
}

/** Tidy the header fields of a word answer in place. */
export function tidyWordHead<T extends { correctForm?: unknown; phonetic?: unknown; pos?: unknown }>(result: T): T {
  result.pos = posText(result.pos)
  result.phonetic = plainText(result.phonetic)
  tidyCorrectForm(result)
  return result
}

/** A correction that is present but not text becomes text, or is removed (null included). */
export function tidyCorrectForm<T extends { correctForm?: unknown }>(result: T): T {
  if (result.correctForm !== undefined && typeof result.correctForm !== 'string') {
    const text = plainText(result.correctForm)
    if (text) result.correctForm = text
    else delete result.correctForm
  }
  return result
}
