import { describe, it, expect } from 'vitest'
import { mermaidId, buildMermaidIdMap, extractMermaidId } from '../src/shared/mermaid-id.ts'

describe('mermaidId', () => {
  it('produces deterministic, Mermaid-safe IDs', () => {
    const a = mermaidId('@deepseek-ai/dsh-session')
    const b = mermaidId('@deepseek-ai/dsh-session')
    expect(a).toBe(b)
    expect(a).toMatch(/^n[a-z0-9]+$/)
    expect(a).not.toContain('@')
    expect(a).not.toContain('/')
    expect(a).not.toContain('-')
  })

  it('produces distinct IDs for distinct inputs', () => {
    const session = mermaidId('@deepseek-ai/dsh-session')
    const agent = mermaidId('@deepseek-ai/dsh-agent')
    expect(session).not.toBe(agent)
  })

  it('builds a reverse lookup map', () => {
    const ids = ['@deepseek-ai/dsh-session', '@deepseek-ai/dsh-agent', 'user']
    const map = buildMermaidIdMap(ids)
    expect(map.get(mermaidId('@deepseek-ai/dsh-session'))).toBe('@deepseek-ai/dsh-session')
    expect(map.get(mermaidId('user'))).toBe('user')
    expect(map.size).toBe(3)
  })

  it('extracts encoded IDs from real flowchart DOM ids', () => {
    const encoded = mermaidId('@deepseek-ai/dsh-session')
    // Mermaid prefixes the id passed to mermaid.render() and appends a counter.
    const domId = `arch-tutor-1787447495732-n0pqoq5gi5s-flowchart-${encoded}-26`
    expect(extractMermaidId(domId)).toBe(encoded)
  })

  it('round-trips through the map for every scanned package shape', () => {
    const sampleIds = [
      '@deepseek-ai/dsh-session',
      '@deepseek-ai/dsh-agent-loop',
      '@deepseek-ai/dsh-client-runtime',
      '@deepseek-ai/dsh-host-webserver',
      'group-core',
      'user',
      'llm',
    ]
    const map = buildMermaidIdMap(sampleIds)
    for (const original of sampleIds) {
      const encoded = mermaidId(original)
      const domId = `arch-tutor-1234-abc-flowchart-${encoded}-7`
      const extracted = extractMermaidId(domId)
      expect(extracted).toBe(encoded)
      expect(map.get(extracted!)).toBe(original)
    }
  })
})
