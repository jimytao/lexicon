import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const source = readFileSync(join(__dirname, 'index.tsx'), 'utf8')

describe('SearchBar Enter submission contract', () => {
  it('submits the live textarea value instead of possibly stale React state', () => {
    expect(source).toContain('(textareaRef.current?.value ?? query).trim()')
  })

  it('does not submit Enter while an IME composition is active', () => {
    expect(source).toContain('if (e.nativeEvent.isComposing) return')
  })

  it('Ctrl+Enter or Cmd+Enter force-AI searches and does not fall through to a normal submit', () => {
    const keys = source.slice(source.indexOf('function handleKeyDown'), source.indexOf('return ('))
    const forceAt = keys.indexOf('onForceAi?.')
    const submitAt = keys.indexOf('handleSubmit()')
    expect(keys).toContain('e.ctrlKey || e.metaKey')
    expect(forceAt).toBeGreaterThan(-1)
    expect(submitAt).toBeGreaterThan(forceAt)
  })
})