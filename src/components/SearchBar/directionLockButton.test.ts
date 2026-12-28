/** L2 (lexicon-docs/14): the IN / OUT button shows what the typed text will really be. */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ query: '', learningDirection: 'in' as 'in' | 'out', settings: {} as Record<string, unknown> }))
vi.mock('../../stores/searchStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../stores/searchStore')>()),
  useSearchStore: () => ({ query: state.query, suggestions: [], learningDirection: state.learningDirection, setQuery() {}, setSuggestions() {}, setLearningDirection() {} }),
}))
vi.mock('../../stores/settingsStore', () => ({ useSettingsStore: () => state.settings }))
vi.mock('../../i18n', () => ({ useT: () => (key: string) => key }))

import { SearchBar } from './index'

const button = () => {
  const html = renderToStaticMarkup(createElement(SearchBar, { onWordSelect() {}, onHistorySelect() {} }))
  const tag = /<button type="button"[^>]*aria-label="search\.direction[^>]*>.*?<\/button>/s.exec(html)?.[0] ?? ''
  const arrow = tag.includes('M12 21V9') ? 'out' : tag.includes('M12 3v12') ? 'in' : 'none'
  return { arrow, label: /<span>([^<]*)<\/span>/.exec(tag)?.[1], locked: tag.includes('aria-disabled="true"'), title: /title="([^"]*)"/.exec(tag)?.[1] }
}

beforeEach(() => {
  state.learningDirection = 'in'
  state.settings = { historyEnabled: true, mainDictionary: 'en-zh', customNativeLanguage: '', monolingualWord: false, monolingualPhrase: false, monolingualSentence: false }
})

describe('direction button', () => {
  it('English or an empty box: the user’s choice, switchable', () => {
    for (const query of ['', 'dart', 'I want to go.']) {
      state.query = query
      for (const d of ['in', 'out'] as const) {
        state.learningDirection = d
        expect(button(), query).toEqual({ arrow: d, label: d.toUpperCase(), locked: false, title: 'search.directionToggle' })
      }
    }
  })
  it('native language: OUT, locked', () => {
    state.query = '满足'
    expect(button()).toEqual({ arrow: 'out', label: 'OUT', locked: true, title: 'search.directionNative' })
    state.settings = { ...state.settings, mainDictionary: 'other', customNativeLanguage: '日本語' }
    state.query = '食べる'
    expect(button()).toEqual({ arrow: 'out', label: 'OUT', locked: true, title: 'search.directionNative' })
  })
  it('any other language: no direction, locked', () => {
    state.query = '食べる'
    expect(button()).toEqual({ arrow: 'none', label: '—', locked: true, title: 'search.directionForeign' })
  })
})
