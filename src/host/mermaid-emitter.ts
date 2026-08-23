import type { GraphEdge, GraphModel, GraphNode, NodeKind } from '../types.ts'
import { mermaidId } from '../shared/mermaid-id.ts'

const KIND_ICONS: Readonly<Record<NodeKind, string>> = {
  package: '📦',
  'package-group': '📂',
  class: '🏗️',
  service: '⚙️',
  event: '📡',
  plugin: '🧩',
  data: '💾',
  user: '👤',
  model: '🤖',
  tool: '🔧',
  system: '🖥️',
}

/** Mermaid flowchart layout direction. */
export type FlowDirection = 'TB' | 'LR'

function escapeLabel(label: string): string {
  return label.replace(/"/g, '&quot;')
}

/**
 * Map a NodeKind to a Mermaid-safe CSS class name. Some kind values like
 * "class" collide with Mermaid flowchart reserved keywords and produce parse
 * errors when used directly in `classDef <name>` / `class <id> <name>`.
 */
function cssClassFor(kind: NodeKind): string {
  return `kind-${kind}`
}

function classDefFor(kind: NodeKind): string {
  const styles: Record<NodeKind, string> = {
    package: 'fill:#eff6ff,stroke:#3b82f6,color:#1e3a8a',
    'package-group': 'fill:#1e3a8a,stroke:#1e40af,color:#ffffff',
    class: 'fill:#f0fdf4,stroke:#22c55e,color:#14532d',
    service: 'fill:#fefce8,stroke:#eab308,color:#713f12',
    event: 'fill:#fdf4ff,stroke:#a855f7,color:#581c87',
    plugin: 'fill:#fff7ed,stroke:#f97316,color:#7c2d12',
    data: 'fill:#f0f9ff,stroke:#0ea5e9,color:#0c4a6e',
    user: 'fill:#ecfeff,stroke:#06b6d4,color:#164e63',
    model: 'fill:#f0fdf4,stroke:#16a34a,color:#14532d',
    tool: 'fill:#fffbeb,stroke:#d97706,color:#78350f',
    system: 'fill:#f8fafc,stroke:#64748b,color:#1e293b',
  }
  return styles[kind]
}

function subgraphId(groupName: string): string {
  return `g${mermaidId(groupName).slice(1)}`
}

/**
 * Emit Mermaid flowchart syntax for a graph model.
 *
 * Use `LR` (left-to-right) for wide diagrams with many subgraphs: Mermaid
 * stacks subgraphs vertically in LR mode, which fits a narrow/tall panel
 * far better than TB's horizontal side-by-side subgraph arrangement.
 */
export function emitMermaid(graph: GraphModel, direction: FlowDirection = 'TB'): string {
  const lines: string[] = []
  lines.push(`flowchart ${direction}`)

  const groups = new Map<string, GraphNode[]>()
  const standalone: GraphNode[] = []
  for (const node of graph.nodes) {
    if (node.group) {
      const arr = groups.get(node.group) ?? []
      arr.push(node)
      groups.set(node.group, arr)
    } else {
      standalone.push(node)
    }
  }

  for (const node of standalone) {
    lines.push(renderNode(node, direction))
  }

  for (const [groupName, nodes] of groups) {
    lines.push(`  subgraph ${subgraphId(groupName)}["${escapeLabel(groupName)}"]`)
    for (const node of nodes) {
      lines.push(renderNode(node, direction))
    }
    lines.push('  end')
  }

  for (const edge of graph.edges) {
    lines.push(renderEdge(edge))
  }

  const classDefs = new Set<NodeKind>()
  for (const node of graph.nodes) {
    classDefs.add(node.kind)
  }
  for (const kind of classDefs) {
    lines.push(`  classDef ${cssClassFor(kind)} ${classDefFor(kind)};`)
  }
  for (const node of graph.nodes) {
    lines.push(`  class ${mermaidId(node.id)} ${cssClassFor(node.kind)};`)
  }

  return lines.join('\n')
}

function renderNode(node: GraphNode, direction: FlowDirection): string {
  const icon = KIND_ICONS[node.kind] ?? ''
  // In LR mode, keep labels compact (single line) so nodes don't grow too tall.
  // In TB mode, show the ctx key on a second line since nodes have more width.
  let label: string
  if (direction === 'LR' || !node.properties?.ctxKey) {
    label = `${icon} ${escapeLabel(node.label)}`
  } else {
    label = `${icon} ${escapeLabel(node.label)}<br/><small>ctx.${node.properties.ctxKey}</small>`
  }
  return `    ${mermaidId(node.id)}["${label}"]`
}

function needsQuotedLabel(label: string): boolean {
  return /[()|[\]{}"']/.test(label)
}

function renderEdge(edge: GraphEdge): string {
  const arrow = edge.kind === 'listens' || edge.kind === 'consumes'
    ? '-.->'
    : '-->'
  if (!edge.label) {
    return `  ${mermaidId(edge.source)} ${arrow} ${mermaidId(edge.target)}`
  }
  const label = needsQuotedLabel(edge.label)
    ? `|"${escapeLabel(edge.label)}"|`
    : `|${escapeLabel(edge.label)}|`
  return `  ${mermaidId(edge.source)} ${arrow}${label} ${mermaidId(edge.target)}`
}

export function emitMermaidSequence(steps: SequenceStep[]): string {
  const lines: string[] = []
  lines.push('sequenceDiagram')
  const participants = new Set<string>()
  for (const step of steps) {
    participants.add(step.from)
    if (step.to) participants.add(step.to)
  }
  for (const p of participants) {
    lines.push(`    participant ${seqId(p)} as ${p}`)
  }
  for (const step of steps) {
    if (step.type === 'message' && step.to) {
      const arrow = step.async ? '--)' : '->>'
      lines.push(`    ${seqId(step.from)}${arrow}${seqId(step.to)}: ${escapeLabel(step.label)}`)
    } else if (step.type === 'note') {
      lines.push(`    Note over ${seqId(step.from)}: ${escapeLabel(step.label)}`)
    } else if (step.type === 'activate') {
      lines.push(`    activate ${seqId(step.from)}`)
    } else if (step.type === 'deactivate') {
      lines.push(`    deactivate ${seqId(step.from)}`)
    }
  }
  return lines.join('\n')
}

function seqId(name: string): string {
  return name.replace(/[^a-zA-Z0-9_]/g, '_')
}

export interface SequenceStep {
  type: 'message' | 'note' | 'activate' | 'deactivate'
  from: string
  to?: string
  label: string
  async?: boolean
}
