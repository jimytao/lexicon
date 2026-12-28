/** D1 (lexicon-docs/14): a typed native language must not load or download any dictionary. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  const map = new Map<string, string>()
  const localStorage = {
    get length() { return map.size },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, String(v)) },
    removeItem: (k: string) => { map.delete(k) },
    key: (i: number) => [...map.keys()][i] ?? null,
  }
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('window', { localStorage })
})

// The engine's own .wasm is served by the web server, which a test does not have.
vi.mock('sql.js', () => ({ default: async () => ({ Database: class { exec() { return [] } close() {} } }) }))

import { setDbBytesSource, warmupDictionary, webDB } from './db.web'
import { useSettingsStore } from '../stores/settingsStore'

const loaded = vi.fn()
beforeEach(() => {
  loaded.mockReset()
  setDbBytesSource(async (id) => { loaded(id); return new ArrayBuffer(0) })
  useSettingsStore.setState({ mainDictionary: 'other', customNativeLanguage: '日本語', monolingualWord: false, monolingualPhrase: false, monolingualSentence: false })
})

describe('no dictionary', () => {
  it('lookups come back empty, so the app goes to the AI', async () => {
    expect(await webDB.lookup('satisfaction')).toBeNull()
    expect(await webDB.lookup('満足')).toBeNull()
    expect(await webDB.suggest('satis')).toEqual([])
    expect(await webDB.suggest('満')).toEqual([])
    expect(await webDB.getRelatedPhrases('take')).toEqual([])
    await warmupDictionary()
    expect(loaded).not.toHaveBeenCalled()
  })

  it('chats and view counts are still kept, without reporting a database failure', async () => {
    const warn = vi.spyOn(console, 'warn')
    await webDB.saveUserWordConversation('dart', JSON.stringify([{ role: 'user', content: 'why?' }]), 'lookup')
    await webDB.recordWordView('dart')
    expect((await webDB.getUserWordMemory('dart'))?.aiConversationsJson).toContain('why?')
    expect((await webDB.getAllUserWordMemories()).map((m) => m.word)).toEqual(['dart'])
    expect(warn).not.toHaveBeenCalled()
    expect(loaded).not.toHaveBeenCalled()
  })

  it.each([
    ['monolingual words', { monolingualWord: true }, 'enen'],
    ['a typed language that has a dictionary', { customNativeLanguage: 'Tiếng Việt' }, 'envi'],
    ['English-Chinese', { mainDictionary: 'en-zh' as const }, 'enzh'],
    ['English-English', { mainDictionary: 'en-en' as const }, 'enen'],
  ])('%s still loads its file on start', async (_name, over, id) => {
    useSettingsStore.setState(over)
    await warmupDictionary()
    expect(loaded.mock.calls).toEqual([[id]])
  })
})
