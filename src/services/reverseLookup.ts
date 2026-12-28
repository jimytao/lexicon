/**
 * Native language → English through the learner's English dictionary.
 *
 * The dictionaries have no word frequencies, so "everyday word" is estimated: how early the
 * meaning comes in the entry, how many example translations use the text itself, and how many
 * examples the entry has. The English-Vietnamese dictionary has few examples, so for that last
 * part it uses a list made from the English-Chinese one (scripts/gen-common-words.mjs).
 */
import { COMMON_ENGLISH_WORDS } from './commonEnglishWords'
import type { SqlRunner } from './db.ops'

/** One meaning whose translation contains the text. */
export interface ReverseRow {
  id: number
  word: string
  zh: string
  seq: number
  /** Examples of the entry, and those whose translation contains the text. */
  examples: number
  uses: number
}

export interface ReverseMatch {
  word: string
  /** The meaning that matched best. */
  zh: string
  /** A meaning is the text itself ("拒绝"), not something that contains it ("拒绝者"). */
  exact: boolean
  examples: number
  uses: number
}

export interface ReverseLanguage {
  /** Every spelling of the text the dictionary may use, lower case. */
  spellings(text: string): string[]
  /** The SQL side of "this translation contains the text": what to compare, and with which pattern. */
  column(zh: string): string
  pattern(spelling: string): string
  separators: RegExp
  /** How far a gloss is from being the text itself: 0 is the same, null is something else. */
  distance(gloss: string, spelling: string): number | null
  contains(gloss: string, spelling: string): boolean
  /** Cost of each earlier meaning in the entry. */
  laterCost: number
  commonness(word: string, examples: number): number
  usesWeight: number
}

export const CHINESE: ReverseLanguage = {
  spellings: (text) => [text],
  column: (zh) => zh,
  pattern: (spelling) => `%${spelling}%`,
  separators: /[；;，,、]/,
  distance: (gloss, spelling) => (gloss === spelling || gloss === `${spelling}的` || gloss === `${spelling}地` ? 0 : null),
  contains: (gloss, spelling) => gloss.includes(spelling),
  laterCost: 0.5,
  commonness: (_word, examples) => 0.8 * Math.log1p(examples),
  usesWeight: 1,
}

/** hòa / hoà, khỏe / khoẻ, thủy / thuỷ: [new place of the tone mark, old place]. */
const TONE_PLACES = [['òóỏõọ', 'a', 'o', 'àáảãạ'], ['òóỏõọ', 'e', 'o', 'èéẻẽẹ'], ['ùúủũụ', 'y', 'u', 'ỳýỷỹỵ']]
  .flatMap(([marked, plain, first, second]) => [...marked].map((letter, i) => [letter + plain, first + second[i]]))
const I_TO_Y: Record<string, string> = { i: 'y', í: 'ý', ì: 'ỳ', ỉ: 'ỷ', ĩ: 'ỹ', ị: 'ỵ' }
/** Words that turn "banana" into "the banana (fruit)" or "refuse" into "the refusing". */
const CLASSIFIER = /^(?:sự|người|cái|con|quả|trái|tính|lòng|việc|nỗi|cuộc|chiếc|cây|làm|được|bị) /

function vietnameseSpellings(text: string): string[] {
  const lower = text.normalize('NFC').toLowerCase()
  const movedTo = (from: 0 | 1) => TONE_PLACES.reduce(
    (spelled, pair) => spelled.replace(new RegExp(`${pair[from]}(?!\\p{L})`, 'gu'), pair[1 - from]), lower)
  const spellings = [lower, movedTo(0), movedTo(1)]
  spellings.push(lower.replace(/(?<=[klm]|qu)[iíìỉĩị](?!\p{L})/gu, (i) => I_TO_Y[i]))
  spellings.push(lower.replace(/(?<!\p{L})cảm ơn(?!\p{L})/gu, 'cám ơn'))
  return [...new Set(spellings)]
}

export const VIETNAMESE: ReverseLanguage = {
  spellings: vietnameseSpellings,
  // From the start of a syllable, so "ăn" does not find "văn".
  column: (zh) => `' ' || ${zh}`,
  pattern: (spelling) => `% ${spelling}%`,
  separators: /[;,/]|\s+hoặc\s+/i,
  distance: (gloss, spelling) => (gloss === spelling ? 0 : gloss.replace(CLASSIFIER, '') === spelling ? 0.5 : null),
  contains: (gloss, spelling) => ` ${gloss}`.includes(` ${spelling}`),
  laterCost: 0.8,
  commonness: (word) => 1.2 * (COMMON_ENGLISH_WORDS.get(word.toLowerCase()) ?? 0),
  usesWeight: 0.5,
}

/** Very common characters are in tens of thousands of meanings; the shortest ones hold the exact ones. */
const MAX_ROWS = 2000

function rowsSql(language: ReverseLanguage, spellings: number): string {
  const contains = (zh: string) => `(${Array(spellings).fill(`${language.column(zh)} LIKE ?`).join(' OR ')})`
  return `
SELECT c.id, c.word, c.zh, c.seq,
       (SELECT COUNT(*) FROM examples WHERE entry_id = c.id) AS examples,
       (SELECT COUNT(*) FROM examples WHERE entry_id = c.id AND ${contains('zh')}) AS uses
FROM (SELECT e.id, e.word, m.zh, m.seq
      FROM meanings m JOIN entries e ON e.id = m.entry_id
      WHERE ${contains('m.zh')} ORDER BY length(m.zh) LIMIT ${MAX_ROWS}) c`
}

/** "[transitive] （断然）拒绝；回绝" → ["拒绝", "回绝"] */
function glossesOf(zh: string, language: ReverseLanguage): string[] {
  return zh
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)|（[^）]*）/g, '')
    .split(language.separators)
    .map((gloss) => gloss.replace(/^[\s。.…~]+|[\s。.…~]+$/g, ''))
}

/** How well one meaning fits: the text itself beats any gloss around it; earlier and shorter is better. */
function fitOf(spellings: string[], row: ReverseRow, language: ReverseLanguage): { exact: boolean; fit: number } {
  const glosses = glossesOf(row.zh, language)
  const fits = glosses.flatMap((gloss, at) => spellings.flatMap((spelling) => {
    const distance = language.distance(gloss, spelling)
    return distance === null ? [] : [6 - distance - language.laterCost * Math.min(at + row.seq - 1, 6)]
  }))
  if (fits.length > 0) return { exact: true, fit: Math.max(...fits) }
  const around = glosses.filter((gloss) => spellings.some((spelling) => language.contains(gloss, spelling)))
  return { exact: false, fit: -0.1 * Math.min(...around.map((gloss) => gloss.length), 20) }
}

export function rankReverseMatches(text: string, rows: ReverseRow[], language: ReverseLanguage = CHINESE): ReverseMatch[] {
  const spellings = language.spellings(text)
  const byWord = new Map<string, ReverseMatch & { fit: number; entries: Set<number> }>()
  for (const row of rows) {
    const { exact, fit } = fitOf(spellings, row, language)
    const key = row.word.toLowerCase()
    let match = byWord.get(key)
    if (!match) {
      match = { word: row.word, zh: row.zh, exact, fit, examples: 0, uses: 0, entries: new Set() }
      byWord.set(key, match)
    } else if (fit > match.fit) {
      Object.assign(match, { word: row.word, zh: row.zh, exact, fit })
    }
    if (!match.entries.has(row.id)) {
      match.entries.add(row.id)
      match.examples += row.examples
      match.uses += row.uses
    }
  }
  return [...byWord.values()]
    .map((match) => ({
      match,
      score: match.fit + language.commonness(match.word, match.examples)
        + language.usesWeight * Math.log1p(match.uses) - (match.word.includes(' ') ? 3 : 0),
    }))
    .sort((a, b) => Number(b.match.exact) - Number(a.match.exact)
      || b.score - a.score
      || a.match.word.length - b.match.word.length
      || (a.match.word < b.match.word ? -1 : 1))
    .map(({ match: { word, zh, exact, examples, uses } }) => ({ word, zh, exact, examples, uses }))
}

export async function reverseMatches(runner: SqlRunner, text: string, language: ReverseLanguage = CHINESE): Promise<ReverseMatch[]> {
  const patterns = language.spellings(text).map((spelling) => language.pattern(spelling))
  const rows = await runner.exec(rowsSql(language, patterns.length), [...patterns, ...patterns])
  return rankReverseMatches(text, rows as unknown as ReverseRow[], language)
}
