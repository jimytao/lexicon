/**
 * E1/E2 (lexicon-docs/13 part 3): after a result fails to draw, the next result
 * (a new query or another mode) must be shown, without waiting for Retry.
 */
import { readFileSync } from 'node:fs'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../stores/settingsStore', () => ({ useSettingsStore: { getState: () => ({ appLanguage: 'en' }) } }))

import { ErrorBoundary } from './ErrorBoundary'

type Props = { children: ReactNode; resetKeys?: unknown[] }

/** A boundary instance whose setState applies at once, as React would after the update. */
function boundary(props: Props) {
  const b = new ErrorBoundary(props as never)
  const setState = vi.fn((s: object) => { b.state = { ...b.state, ...s } })
  b.setState = setState as never
  return { b, setState }
}

/** Give the boundary new props, as a re-render does, and run its update hook. */
function update(b: ErrorBoundary, next: Props) {
  const prev = b.props
  ;(b as unknown as { props: Props }).props = next
  ;(b as unknown as { componentDidUpdate?: (p: Props) => void }).componentDidUpdate?.(prev)
}

const shown = (b: ErrorBoundary) => renderToStaticMarkup(createElement('div', null, b.render()))
const first = { word: 'zzother' }
const next = { word: 'dart' }

describe('error card resets on the next result (E1)', () => {
  it('a new result replaces the error card', () => {
    const { b } = boundary({ children: 'RESULT', resetKeys: ['ai', first] })
    b.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'))
    expect(shown(b)).toContain('boom')
    update(b, { children: 'RESULT', resetKeys: ['ai', next] })
    expect(b.state.hasError).toBe(false)
    expect(shown(b)).toContain('RESULT')
  })

  it('a mode change replaces the error card', () => {
    const { b } = boundary({ children: 'RESULT', resetKeys: ['ai', first] })
    b.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'))
    update(b, { children: 'RESULT', resetKeys: ['core', first] })
    expect(b.state.hasError).toBe(false)
  })

  it('a shorter key list also counts as a change', () => {
    const { b } = boundary({ children: 'RESULT', resetKeys: ['ai', first] })
    b.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'))
    update(b, { children: 'RESULT', resetKeys: ['ai'] })
    expect(b.state.hasError).toBe(false)
  })

  it('the same result keeps the error card (no retry loop while typing)', () => {
    const { b, setState } = boundary({ children: 'RESULT', resetKeys: ['ai', first] })
    b.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'))
    update(b, { children: 'RESULT', resetKeys: ['ai', first] })
    expect(b.state.hasError).toBe(true)
    expect(setState).not.toHaveBeenCalled()
  })

  it('nothing happens when there is no error', () => {
    const { b, setState } = boundary({ children: 'RESULT', resetKeys: ['ai', first] })
    update(b, { children: 'RESULT', resetKeys: ['ai', next] })
    expect(setState).not.toHaveBeenCalled()
  })

  it('(control) Retry still clears the error', () => {
    const { b } = boundary({ children: 'RESULT' })
    b.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'))
    const card = b.render() as { props: { children: Array<{ type?: string; props?: { onClick?: () => void } }> } }
    card.props.children.find((c) => c?.type === 'button')?.props?.onClick?.()
    expect(b.state.hasError).toBe(false)
  })
})

describe('the app passes what identifies a result (E2)', () => {
  it('resetKeys holds the mode and every kind of result', () => {
    const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8')
    const tag = /<ErrorBoundary\b([^>]*)>/.exec(app)?.[1] ?? ''
    const keys = /resetKeys=\{\[([^\]]*)\]\}/.exec(tag)?.[1].split(',').map((s) => s.trim()) ?? []
    expect(keys.sort()).toEqual(['aiFullResult', 'combinedPhraseResult', 'combinedResult', 'mode', 'phraseResult', 'wordResult'])
  })
})
