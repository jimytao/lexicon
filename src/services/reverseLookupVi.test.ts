/** Vietnamese → English in the real dictionary: the everyday word first, whichever way the Vietnamese is spelled. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import initSqlJs from 'sql.js'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const map = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)) },
    removeItem: (k: string) => { map.delete(k) },
    key: (i: number) => [...map.keys()][i] ?? null,
  })
})
vi.mock('zustand/middleware', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand/middleware')>()
  return { ...actual, persist: (initializer: unknown) => initializer }
})

import { useSettingsStore } from '../stores/settingsStore'
import { COMMON_ENGLISH_WORDS } from './commonEnglishWords'
import { lookupWithRunner, suggestWithRunner, type SqlRunner, type SqlValue } from './db.ops'
import { VIETNAMESE, rankReverseMatches, type ReverseRow } from './reverseLookup'

let runner: SqlRunner
beforeAll(async () => {
  const SQL = await initSqlJs()
  const db = new SQL.Database(readFileSync(join(__dirname, '../../public/assets/databases/lexicon_vi.db')))
  runner = {
    exec: async (sql, params) => {
      const [r] = db.exec(sql, params as SqlValue[])
      return r ? r.values.map((v) => Object.fromEntries(r.columns.map((c, i) => [c, v[i] as SqlValue]))) : []
    },
  }
})
beforeEach(() => {
  useSettingsStore.setState({ mainDictionary: 'en-vi', monolingualWord: false, monolingualPhrase: false, monolingualSentence: false })
})
const found = async (text: string) => (await lookupWithRunner(runner, text))?.word.toLowerCase() ?? null
const listed = async (text: string, limit?: number) => (await suggestWithRunner(runner, text, limit)).map((s) => s.word.toLowerCase())

describe('lookup', () => {
  it.each([
    ['từ chối', 'refuse'], ['bệnh viện', 'hospital'], ['tăng', 'increase'], ['nước', 'water'], ['tiền', 'money'], ['quả táo', 'apple'],
  ])('%s opens %s', async (text, word) => {
    expect(await found(text)).toBe(word)
  })

  it('takes either place for the tone mark, i or y, and both ways to say thanks', async () => {
    for (const [a, b] of [['sức khỏe', 'sức khoẻ'], ['hòa bình', 'hoà bình'], ['thủy ngân', 'thuỷ ngân'], ['lí do', 'lý do'], ['kĩ thuật', 'kỹ thuật'], ['cảm ơn', 'cám ơn'], ['Từ Chối', 'từ chối'], ['từ chối'.normalize('NFD'), 'từ chối']]) {
      expect(await found(a), a).not.toBeNull()
      expect(await found(a), a).toBe(await found(b))
    }
    expect(await found('sức khỏe')).toBe('health')
    expect(await found('cảm ơn')).toBe('thank')
  })

  it('tries both places for the tone mark whichever one was typed', () => {
    expect(VIETNAMESE.spellings('thuỷ ngân')).toContain('thủy ngân')
    expect(VIETNAMESE.spellings('thủy ngân')).toContain('thuỷ ngân')
    expect(VIETNAMESE.spellings('hoàn toàn')).toEqual(['hoàn toàn'])
  })

  it('ignores a final full stop', async () => {
    expect(await found('từ chối.')).toBe('refuse')
  })

  it('finds words without any accent, and words the dictionary lists with a classifier', async () => {
    expect(['buy', 'purchase']).toContain(await found('mua'))
    expect(await found('phim')).toBe('film')
    expect(await found('chuối')).toBe('banana')
  })

  it('a meaning that only contains the text is no answer, so the app asks the AI', async () => {
    for (const text of ['trường đại học y', 'tôi muốn từ chối anh ấy']) expect(await found(text), text).toBeNull()
  })

  it('English still opens its own entry, also when Vietnamese spells a word the same way', async () => {
    expect(await found('dart')).toBe('dart')
    expect(await found('ban')).toBe('ban')
    expect(await found('hte')).toBeNull()
  })

  it('is not used with the English-English dictionary', async () => {
    useSettingsStore.setState({ monolingualWord: true, monolingualPhrase: true })
    expect(await found('từ chối')).toBeNull()
    expect(await listed('từ chối')).toEqual([])
  })
})

describe('suggestions', () => {
  it('list English words for Vietnamese text, with the meaning that matched', async () => {
    const items = await suggestWithRunner(runner, 'từ chối')
    expect(items.slice(0, 5).map((s) => s.word)).toContain('refuse')
    expect(items.length).toBeLessThanOrEqual(20)
    expect(items.every((s) => s.zhBrief.toLowerCase().includes('từ chối'))).toBe(true)
    expect((await listed('sức khỏe'))[0]).toBe('health')
    expect(await listed('mua')).toContain('buy')
    expect(await listed('từ chối', 3)).toHaveLength(3)
  })

  it('match whole syllables: ăn is not in văn', async () => {
    const briefs = (await suggestWithRunner(runner, 'ăn', 5000)).map((s) => ` ${s.zhBrief.toLowerCase()}`)
    expect(briefs.length).toBeGreaterThan(500)
    expect(briefs.every((zh) => /[\s(]ăn/.test(zh))).toBe(true)
  })

  it('stay the English ones for English text', async () => {
    expect((await listed('refu')).every((w) => w.startsWith('refu'))).toBe(true)
    expect((await listed('ban')).every((w) => w.startsWith('ban'))).toBe(true)
  })
})

describe('ranking', () => {
  const row = (word: string, zh: string, more: Partial<ReverseRow> = {}): ReverseRow => ({ id: word.length * 100 + word.charCodeAt(0), word, zh, seq: 1, examples: 0, uses: 0, ...more })
  const order = (text: string, rows: ReverseRow[]) => rankReverseMatches(text, rows, VIETNAMESE).map((m) => m.word)
  const exact = (text: string, zh: string) => rankReverseMatches(text, [row('x', zh)], VIETNAMESE)[0]?.exact

  it('knows when a meaning is the text itself', () => {
    for (const zh of ['từ chối', 'Từ chối', 'khước từ, từ chối', 'cự tuyệt; từ chối', 'cự tuyệt/từ chối', 'cự tuyệt hoặc từ chối', 'từ chối (lời mời)', 'sự từ chối', 'bị từ chối']) expect(exact('từ chối', zh), zh).toBe(true)
    for (const zh of ['từ chối không làm', 'người hay từ chối', '(từ chối) khước từ']) expect(exact('từ chối', zh), zh).not.toBe(true)
  })

  it('prefers the common word, the earlier meaning, and the plain meaning over one with a classifier', () => {
    expect(COMMON_ENGLISH_WORDS.get('money')).toBeGreaterThan(COMMON_ENGLISH_WORDS.get('oof') ?? 0)
    expect(order('tiền', [row('oof', 'tiền'), row('money', 'tiền, tiền tệ')])).toEqual(['money', 'oof'])
    expect(order('tiền', [row('aaa', 'tiền', { seq: 3 }), row('zzz', 'tiền')])).toEqual(['zzz', 'aaa'])
    expect(order('tiền', [row('aaa', 'cái tiền'), row('zzz', 'tiền')])).toEqual(['zzz', 'aaa'])
    expect(order('tiền', [row('aaa', 'tiền'), row('zzz', 'tiền', { uses: 3 })])).toEqual(['zzz', 'aaa'])
  })
})
