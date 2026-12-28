/**
 * Chinese → English through the English-Chinese dictionary.
 *
 * The dictionary has no word frequencies, so "everyday word" is estimated from what it does
 * have: how early the meaning comes in the entry, how many examples the entry has, and how
 * many of those translations use the text itself.
 */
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

/** Very common characters are in tens of thousands of meanings; the shortest ones hold the exact ones. */
const MAX_ROWS = 2000

const ROWS_SQL = `
SELECT c.id, c.word, c.zh, c.seq,
       (SELECT COUNT(*) FROM examples WHERE entry_id = c.id) AS examples,
       (SELECT COUNT(*) FROM examples WHERE entry_id = c.id AND zh LIKE ?) AS uses
FROM (SELECT e.id, e.word, m.zh, m.seq
      FROM meanings m JOIN entries e ON e.id = m.entry_id
      WHERE m.zh LIKE ? ORDER BY length(m.zh) LIMIT ${MAX_ROWS}) c`

/** "[transitive] （断然）拒绝；回绝" → ["拒绝", "回绝"] */
function glossesOf(zh: string): string[] {
  return zh
    .replace(/\[[^\]]*\]|\([^)]*\)|（[^）]*）/g, '')
    .split(/[；;，,、]/)
    .map((gloss) => gloss.replace(/^[\s。.…~]+|[\s。.…~]+$/g, ''))
}

/** How well one meaning fits: the text itself beats any gloss around it; earlier and shorter is better. */
function fitOf(text: string, row: ReverseRow): { exact: boolean; fit: number } {
  const glosses = glossesOf(row.zh)
  const at = glosses.findIndex((gloss) => gloss === text || gloss === `${text}的` || gloss === `${text}地`)
  if (at >= 0) return { exact: true, fit: 6 - 0.5 * Math.min(at + row.seq - 1, 6) }
  const shortest = Math.min(...glosses.filter((gloss) => gloss.includes(text)).map((gloss) => gloss.length), 20)
  return { exact: false, fit: -0.1 * shortest }
}

export function rankReverseMatches(text: string, rows: ReverseRow[]): ReverseMatch[] {
  const byWord = new Map<string, ReverseMatch & { fit: number; entries: Set<number> }>()
  for (const row of rows) {
    const { exact, fit } = fitOf(text, row)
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
      score: match.fit + 0.8 * Math.log1p(match.examples) + Math.log1p(match.uses) - (match.word.includes(' ') ? 3 : 0),
    }))
    .sort((a, b) => Number(b.match.exact) - Number(a.match.exact)
      || b.score - a.score
      || a.match.word.length - b.match.word.length
      || (a.match.word < b.match.word ? -1 : 1))
    .map(({ match: { word, zh, exact, examples, uses } }) => ({ word, zh, exact, examples, uses }))
}

export async function reverseMatches(runner: SqlRunner, text: string): Promise<ReverseMatch[]> {
  const rows = await runner.exec(ROWS_SQL, [`%${text}%`, `%${text}%`])
  return rankReverseMatches(text, rows as unknown as ReverseRow[])
}
