/** Chinese → English in the real dictionary: the everyday word first, and no word at all rather than a wrong one. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import initSqlJs from 'sql.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { lookupWithRunner, suggestWithRunner, type SqlRunner, type SqlValue } from './db.ops'
import { rankReverseMatches, type ReverseRow } from './reverseLookup'

let runner: SqlRunner
beforeAll(async () => {
  const SQL = await initSqlJs()
  const db = new SQL.Database(readFileSync(join(__dirname, '../../public/assets/databases/lexicon.db')))
  runner = {
    exec: async (sql, params) => {
      const [r] = db.exec(sql, params as SqlValue[])
      return r ? r.values.map((v) => Object.fromEntries(r.columns.map((c, i) => [c, v[i] as SqlValue]))) : []
    },
  }
})
const found = async (text: string) => (await lookupWithRunner(runner, text))?.word ?? null
const listed = async (text: string, limit?: number) => (await suggestWithRunner(runner, text, limit)).map((s) => s.word)

describe('lookup', () => {
  it.each([
    ['拒绝', 'refuse'], ['努力', 'effort'], ['礼貌', 'courtesy'], ['满足', 'satisfy'],
    ['朋友', 'friend'], ['医院', 'hospital'], ['重要', 'important'], ['水', 'water'], ['人', 'person'],
    ['美丽的', 'beautiful'], ['半途而废', 'fall by the wayside'],
  ])('%s → %s is what the learner gets or sees near the top', async (text, word) => {
    expect((await listed(text)).slice(0, 5)).toContain(word)
    expect((await listed(text)).slice(0, 5)).toContain(await found(text))
  })

  it.each([['拒绝', 'refuse'], ['朋友', 'friend'], ['医院', 'hospital'], ['水', 'water']])('%s opens %s', async (text, word) => {
    expect(await found(text)).toBe(word)
  })

  it('a meaning that only contains the text is no answer, so the app asks the AI', async () => {
    for (const text of ['上网', '出差', '委婉', '我想礼貌地拒绝他']) expect(await found(text), text).toBeNull()
  })

  it('English still opens its own entry', async () => {
    expect(await found('dart')).toBe('dart')
    expect(await found('give up')).toBe('give up')
  })
})

describe('suggestions', () => {
  it('keep the near matches, show the meaning that matched, and list a word once', async () => {
    expect(await listed('委婉')).toContain('euphemism')
    const items = await suggestWithRunner(runner, '满足')
    expect(items.length).toBeLessThanOrEqual(20)
    expect(items.every((s) => s.zhBrief.includes('满足'))).toBe(true)
    expect(new Set(items.map((s) => s.word)).size).toBe(items.length)
    expect(await listed('满足', 3)).toHaveLength(3)
  })

  it('are empty when nothing contains the text', async () => {
    expect(await listed('大丈夫')).toEqual([])
  })
})

describe('rankReverseMatches', () => {
  const row = (word: string, zh: string, more: Partial<ReverseRow> = {}): ReverseRow => ({ id: word.length * 100 + word.charCodeAt(0), word, zh, seq: 1, examples: 0, uses: 0, ...more })
  const order = (rows: ReverseRow[]) => rankReverseMatches('拒绝', rows).map((m) => m.word)
  const exact = (zh: string) => rankReverseMatches('拒绝', [row('x', zh)])[0].exact

  it('knows when a meaning is the text itself', () => {
    for (const zh of ['拒绝', '拒绝的', '拒绝地', '[transitive] 回绝；拒绝', '推却, 拒绝。', '（断然）拒绝', '拒绝（某人）', '(formal) 拒绝、否认']) expect(exact(zh), zh).toBe(true)
    for (const zh of ['拒绝者', '不准许；拒绝给', '遭到拒绝', '（拒绝）否认']) expect(exact(zh), zh).toBe(false)
  })

  it('puts the exact meaning first, then the earlier sense, then the better illustrated word', () => {
    expect(order([row('a', '拒绝给', { examples: 50 }), row('b', '拒绝')])).toEqual(['b', 'a'])
    expect(order([row('a', '拒绝给', { examples: 900 }), row('b', '拒绝', { seq: 8 })])).toEqual(['b', 'a'])
    expect(order([row('a', '拒绝', { seq: 4 }), row('b', '拒绝')])).toEqual(['b', 'a'])
    expect(order([row('a', '否认；推却；拒绝'), row('b', '拒绝')])).toEqual(['b', 'a'])
    expect(order([row('a', '拒绝'), row('b', '拒绝', { examples: 5 })])).toEqual(['b', 'a'])
    expect(order([row('a', '拒绝'), row('b', '拒绝', { uses: 2 })])).toEqual(['b', 'a'])
    expect(order([row('a b', '拒绝'), row('refusal', '拒绝')])).toEqual(['refusal', 'a b'])
    expect(order([row('a', '遭到无理拒绝'), row('b', '遭拒绝')])).toEqual(['b', 'a'])
  })

  it('counts an entry’s examples once however many of its senses match, and adds up entries', () => {
    const [m] = rankReverseMatches('拒绝', [row('a', '拒绝', { id: 1, examples: 4 }), row('a', '拒绝', { id: 1, seq: 2, examples: 4 }), row('a', '拒绝', { id: 2, examples: 3 })])
    expect(m.examples).toBe(7)
  })
})
