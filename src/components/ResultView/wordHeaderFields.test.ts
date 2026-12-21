/**
 * H1 (lexicon-docs/13 part 3): the word header must survive an AI reply whose
 * part of speech or phonetic is missing or not plain text, including answers
 * that are already saved in the cache.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../stores/settingsStore', () => ({
  useSettingsStore: () => ({ pronunciationAccent: 'us', autoPlayPronunciation: false }),
}))
vi.mock('../../stores/searchStore', () => ({ detectLanguage: () => 'en' }))
vi.mock('../../services/audio', () => ({ playPronunciation: vi.fn() }))
vi.mock('../../hooks/useResolvedDark', () => ({ useResolvedDark: () => false }))
vi.mock('../../i18n', () => ({ useT: () => (key: string) => key }))

import { WordHeader } from './WordHeader'

const header = (pos: unknown, phonetic: unknown = '/dɑːt/', word: unknown = 'dart') =>
  renderToStaticMarkup(createElement(WordHeader, { word, phonetic, pos } as never))

/** The POS badges, in order. */
const badges = (html: string) => [...html.matchAll(/tracking-widest[^>]*>([^<]*)<\/span>/g)].map((m) => m[1])

describe('word header with incomplete AI fields', () => {
  it('(control) a normal "noun/verb" shows two badges', () => {
    expect(badges(header('noun/verb'))).toEqual(['noun', 'verb'])
  })

  it.each([
    ['missing', undefined],
    ['null', null],
    ['a number', 3],
    ['an object', { primary: 'noun' }],
  ])('a part of speech that is %s still shows the word, with no badge', (_label, pos) => {
    const html = header(pos)
    expect(html).toContain('>dart</h1>')
    expect(badges(html)).toEqual([])
  })

  it('a part of speech given as a list shows one badge each', () => {
    expect(badges(header(['noun', 'verb']))).toEqual(['noun', 'verb'])
  })

  it('a phonetic that is not text is left out instead of breaking the page', () => {
    const html = header('noun', { uk: '/dɑːt/' })
    expect(html).toContain('>dart</h1>')
    expect(html).not.toContain('font-mono')
  })

  it('a headword that is not text falls back to nothing rather than breaking the page', () => {
    expect(() => header('noun', '', { word: 'dart' })).not.toThrow()
  })
})
