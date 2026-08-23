import { describe, it, expect } from 'vitest'
import { SourceAnalyzer } from '../src/host/source-analyzer.ts'
import { DiagramEngine } from '../src/host/diagram-engine.ts'

// Tests need a dsh source tree to scan. Set DSH_ROOT to point at one;
// defaults to the sibling deepseek-harness checkout used during development.
const DSH_ROOT = process.env.DSH_ROOT
  ?? new URL('../../../deepseek-harness', import.meta.url).pathname

describe('SourceAnalyzer', () => {
  it('scans packages from dsh source tree', async () => {
    const analyzer = new SourceAnalyzer(DSH_ROOT)
    await analyzer.initialize()
    const packages = analyzer.getPackages()
    expect(packages.length).toBeGreaterThan(20)
    const names = packages.map(p => p.shortName)
    expect(names).toContain('session')
    expect(names).toContain('agent')
    expect(names).toContain('llm')
    expect(names).toContain('tools')
  })

  it('identifies package groups', async () => {
    const analyzer = new SourceAnalyzer(DSH_ROOT)
    await analyzer.initialize()
    const groups = analyzer.getGroups()
    const groupNames = groups.map(g => g.name)
    expect(groupNames).toContain('core')
    expect(groupNames).toContain('llm')
    expect(groupNames).toContain('client')
  })

  it('extracts ctx keys for known services', async () => {
    const analyzer = new SourceAnalyzer(DSH_ROOT)
    await analyzer.initialize()
    const session = analyzer.getPackage('@deepseek-ai/dsh-session')
    expect(session?.ctxKey).toBe('sessions')
    const llm = analyzer.getPackage('@deepseek-ai/dsh-llm')
    expect(llm?.ctxKey).toBe('llm')
  })
})

describe('DiagramEngine', () => {
  it('generates package architecture diagram', async () => {
    const analyzer = new SourceAnalyzer(DSH_ROOT)
    const engine = new DiagramEngine(analyzer)
    const result = await engine.build('package-architecture')
    expect(result.mermaid).toContain('flowchart LR')
    expect(result.mermaid).toContain('session')
    expect(result.graph.nodes.length).toBeGreaterThan(5)
    expect(result.graph.edges.length).toBeGreaterThan(0)
  })

  it('generates core flow diagram', async () => {
    const analyzer = new SourceAnalyzer(DSH_ROOT)
    const engine = new DiagramEngine(analyzer)
    const result = await engine.build('core-flow')
    expect(result.mermaid).toContain('flowchart')
    expect(result.mermaid).toContain('LLM')
  })

  it('generates event sequence diagram', async () => {
    const analyzer = new SourceAnalyzer(DSH_ROOT)
    const engine = new DiagramEngine(analyzer)
    const result = await engine.build('event-sequence')
    expect(result.mermaid).toContain('sequenceDiagram')
    expect(result.mermaid).toContain('agent/pre-step')
  })

  it('drills down into a package', async () => {
    const analyzer = new SourceAnalyzer(DSH_ROOT)
    const engine = new DiagramEngine(analyzer)
    const result = await engine.drillDown('@deepseek-ai/dsh-session')
    expect(result.graph.nodes.some(n => n.id === '@deepseek-ai/dsh-session')).toBe(true)
    expect(result.mermaid).toContain('session')
  })

  it('returns node details', async () => {
    const analyzer = new SourceAnalyzer(DSH_ROOT)
    await analyzer.initialize()
    const engine = new DiagramEngine(analyzer)
    const details = engine.getNodeDetails('@deepseek-ai/dsh-session')
    expect(details).toBeDefined()
    expect(details?.label).toBe('session')
    expect(details?.ctxKey).toBe('sessions')
    expect(details?.codeRefs.length).toBeGreaterThan(0)
  })
})
