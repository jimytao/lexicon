import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = readFileSync(join(__dirname, 'SettingsView.tsx'), 'utf8')

describe('SettingsView scrolling', () => {
  // App.tsx owns the one scroll container (h-screen overflow-y-auto + pb-safe). A second
  // full-height scroller here shows two scrollbars wherever the bottom safe area is not 0.
  it('leaves page scrolling to the App container', () => {
    const root = src.match(/<div className="([^"]*\bpb-nav-safe\b[^"]*)"/)?.[1]
    expect(root).toBeDefined()
    expect(root).not.toMatch(/overflow-(y-)?(auto|scroll)|\b(max-)?h-(screen|dvh|full)\b/)
  })
})
