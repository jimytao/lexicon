/** T10 (lexicon-docs/13): the history list shows which direction each query used. */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// zustand's hook renders its *initial* state on the server; read the live state instead.
vi.mock('../../stores/historyStore', () => {
  const words = [
    { word: 'alpha', lookupAiMode: null, coreAiMode: null, direction: 'in' },
    { word: 'bravo', lookupAiMode: null, coreAiMode: null, direction: 'out' },
    { word: 'legacy', lookupAiMode: null, coreAiMode: null },
    // Saved before the tag followed the typed language (lexicon-docs/14, H2).
    { word: '食べる', lookupAiMode: null, coreAiMode: null, direction: 'out' },
    { word: '满足', lookupAiMode: null, coreAiMode: null, direction: 'in' },
    { word: '委婉', lookupAiMode: null, coreAiMode: null },
  ]
  return { useHistoryStore: () => ({ words, remove: () => {}, clear: () => {} }) }
})
vi.mock('../../stores/resultStore', () => ({
  useResultStore: () => ({ aiCache: {}, aiFullCache: {}, phraseCache: {}, evictCacheEntry: () => {} }),
}))
vi.mock('../../stores/chatStore', () => ({ useChatStore: { getState: () => ({}) } }))
vi.mock('../../i18n', () => ({ useT: () => (key: string) => key }))

import { HistoryList } from './HistoryList'

let rows: Record<string, string>
beforeEach(() => {
  const html = renderToStaticMarkup(createElement(HistoryList, { onSelect: () => {} }))
  rows = Object.fromEntries(
    html.split('<li').slice(1).map((row) => [/alpha|bravo|legacy|食べる|满足|委婉/.exec(row)?.[0] ?? '?', row]),
  )
})

describe('history list direction tag', () => {
  it('marks IN and OUT entries', () => {
    expect(rows.alpha).toContain('>IN<')
    expect(rows.alpha).not.toContain('>OUT<')
    expect(rows.bravo).toContain('>OUT<')
    expect(rows.bravo).not.toContain('>IN<')
    expect(rows.alpha).toContain('title="history.directionIn"')
    expect(rows.bravo).toContain('title="history.directionOut"')
  })

  it('shows no mark on entries saved before directions were recorded', () => {
    expect(rows.legacy).toContain('legacy')
    expect(rows.legacy).not.toMatch(/>(IN|OUT)</)
  })

  it('H2 corrects tags saved by older versions: native is OUT, other languages have none', () => {
    expect(rows['食べる']).not.toMatch(/>(IN|OUT)</)
    expect(rows['满足']).toContain('>OUT<')
    expect(rows['满足']).not.toContain('>IN<')
    expect(rows['委婉']).not.toMatch(/>(IN|OUT)</)
  })
})
