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
