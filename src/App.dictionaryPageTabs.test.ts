/**
 * Lookup / Pure Core / Try Again on a dictionary page ask about what the user typed.
 * A reverse hit shows another word's entry ("委婉" → "at rest"); that entry is not the query.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { dictionaryPageQuery } from './utils/searchPath'

describe('dictionaryPageQuery', () => {
  it.each([
    ['委婉', '委婉', 'at rest', '委婉'],
    ['dart.', 'dart.', 'dart', 'dart.'],
    ['give up', ' Give up ', 'give up', 'give up'],
    ['Polish', 'polish', 'polish', 'Polish'],
  ])('%s with %j in the box (entry %s) asks about %s', (submitted, typed, entry, expected) => {
    expect(dictionaryPageQuery(submitted, typed, entry)).toBe(expected)
  })

  it('an emptied box still means the page on screen', () => {
    expect(dictionaryPageQuery('委婉', '  ', 'at rest')).toBe('委婉')
  })

  it('without a submitted query the entry is all there is', () => {
    expect(dictionaryPageQuery('', '', 'dart')).toBe('dart')
  })

  it('other text in the box is a new lookup, not this page', () => {
    expect(dictionaryPageQuery('dart', 'satisfaction', 'dart')).toBeNull()
    expect(dictionaryPageQuery('委婉', 'at rest', 'at rest')).toBeNull()
  })
})

it('App never asks the AI about, or lists in history, the entry’s own word', () => {
  // Server rendering cannot reach a dictionary page's tabs (they need a re-render), so this checks the wiring.
  const app = readFileSync(join(__dirname, 'App.tsx'), 'utf8')
  const calls = app.match(/(?:triggerCombinedLookup|setCombinedResult|getCachedCombined|upgradeHistory|rememberSearchLane)\([^,\n]*/g) ?? []
  expect(calls.length).toBeGreaterThan(20)
  expect(calls.filter((c) => /\.word\b/.test(c))).toEqual([])
  const tab = app.slice(app.indexOf('function handleModeChange'), app.indexOf('function handleRetry'))
  expect(tab).toContain('const pageQuery = dictionaryPageQuery(activeSearch.word, currentQuery, currentWord.word)')
  expect(tab).toMatch(/if \(pageQuery === null\) \{[^}]*handleWordSelect\(currentQuery\.trim\(\)\)\s+return/)
  expect(app.slice(app.indexOf('function handleRetry'))).toContain('const pageQuery = activeSearch.word || wordResult.word')
})
