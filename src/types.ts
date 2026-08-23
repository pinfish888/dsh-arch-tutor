export type DiagramType =
  | 'package-architecture'
  | 'core-flow'
  | 'event-sequence'
  | 'class-hierarchy'
  | 'capability-seams'
  | 'state-machine'

export type NodeKind =
  | 'package'
  | 'package-group'
  | 'class'
  | 'service'
  | 'event'
  | 'plugin'
  | 'data'
  | 'user'
  | 'model'
  | 'tool'
  | 'system'

export type EdgeKind =
  | 'imports'
  | 'calls'
  | 'emits'
  | 'listens'
  | 'provides'
  | 'consumes'
  | 'extends'
  | 'data-flow'
  | 'depends-on'

export interface PackageInfo {
  readonly name: string
  readonly shortName: string
  readonly group: string
  readonly path: string
  readonly description: string
  readonly ctxKey: string | undefined
  readonly dependencies: readonly string[]
}

export interface GraphNode {
  readonly id: string
  readonly label: string
  readonly kind: NodeKind
  readonly group?: string | undefined
  readonly description?: string | undefined
  readonly codeRefs?: readonly CodeReference[] | undefined
  readonly analogy?: string | undefined
  readonly properties?: Readonly<Record<string, string>> | undefined
}

export interface GraphEdge {
  readonly source: string
  readonly target: string
  readonly label?: string | undefined
  readonly kind: EdgeKind
}

export interface CodeReference {
  readonly package: string
  readonly path: string
  readonly lineStart?: number | undefined
  readonly lineEnd?: number | undefined
  readonly symbol?: string | undefined
}

export interface GraphModel {
  readonly nodes: readonly GraphNode[]
  readonly edges: readonly GraphEdge[]
  readonly metadata: {
    readonly title: string
    readonly description: string
    readonly type: DiagramType
    readonly focusPath: readonly string[]
  }
}

export interface DiagramResult {
  readonly mermaid: string
  readonly graph: GraphModel
  readonly diagramType: DiagramType
}

export interface ArchTutorConfig {
  readonly dshSourcePath?: string | undefined
  readonly defaultView: DiagramType
}
