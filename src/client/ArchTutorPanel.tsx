import { useState, useEffect, useCallback } from 'react'
import { MermaidRenderer } from './MermaidRenderer'

const VIEWS: { value: string; label: string; icon: string }[] = [
  { value: 'package-architecture', label: '包架构总览', icon: '📦' },
  { value: 'core-flow', label: '核心流转图', icon: '🔄' },
  { value: 'event-sequence', label: '事件时序图', icon: '📡' },
  { value: 'class-hierarchy', label: '类关系图', icon: '🏗️' },
  { value: 'capability-seams', label: '能力 Seam 图', icon: '🔌' },
  { value: 'state-machine', label: '状态机图', icon: '⚙️' },
]

interface DiagramNode {
  id: string
  label: string
  kind: string
  description?: string
  analogy?: string
  group?: string
  properties?: Record<string, string>
  codeRefs?: { path: string }[]
}

interface DiagramResult {
  mermaid: string
  graph: {
    nodes: DiagramNode[]
    metadata: { title: string; description: string; type: string; focusPath: string[] }
  }
  diagramType: string
}

interface NodeDetails {
  id: string
  label: string
  kind: string
  description: string
  group?: string
  ctxKey?: string
  analogy?: string
  codeRefs: { path: string }[]
  dependencies: string[]
  groupDescription?: string
}

async function fetchApi<T>(path: string): Promise<T> {
  const res = await fetch(`/api/arch-tutor${path}`)
  if (!res.ok) throw new Error(`API error: ${res.status}`)
  return res.json()
}

export function ArchTutorPanel({ onClose }: { onClose?: () => void }) {
  const [view, setView] = useState('package-architecture')
  const [diagram, setDiagram] = useState<DiagramResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedNode, setSelectedNode] = useState<NodeDetails | null>(null)
  const [focusPath, setFocusPath] = useState<string[]>(['架构总览'])
  const [drilledPackage, setDrilledPackage] = useState<string | undefined>(undefined)

  const loadDiagram = useCallback(async (type: string) => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchApi<DiagramResult>(`/diagram?type=${encodeURIComponent(type)}`)
      setDiagram(result)
      if (result.graph.metadata.focusPath.length > 0) {
        setFocusPath(result.graph.metadata.focusPath)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadDrillDown = useCallback(async (pkgName: string) => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchApi<DiagramResult>(`/drill/${encodeURIComponent(pkgName)}`)
      setDiagram(result)
      setFocusPath(['架构总览', pkgName.replace('@deepseek-ai/dsh-', '')])
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (drilledPackage) {
      loadDrillDown(drilledPackage)
    } else {
      loadDiagram(view)
    }
  }, [view, drilledPackage, loadDiagram, loadDrillDown])

  const handleNodeClick = useCallback(async (originalNodeId: string) => {
    // The MermaidRenderer now resolves the DOM id back to the ORIGINAL graph
    // node id, so we can look the node up directly in the current graph.
    const node = diagram?.graph.nodes.find(n => n.id === originalNodeId)
    if (!node) return

    if (node.kind === 'package') {
      // Packages carry rich server-side details (analogy, dependencies,
      // group description). Fetch them; fall back to graph data on error.
      try {
        const details = await fetchApi<NodeDetails>(`/node/${encodeURIComponent(originalNodeId)}`)
        setSelectedNode(details)
        return
      } catch {
        // fall through to local rendering
      }
    }

    setSelectedNode({
      id: node.id,
      label: node.label,
      kind: node.kind,
      description: node.description ?? '',
      ...(node.group !== undefined ? { group: node.group } : {}),
      ...(node.properties?.ctxKey !== undefined ? { ctxKey: node.properties.ctxKey } : {}),
      ...(node.analogy !== undefined ? { analogy: node.analogy } : {}),
      codeRefs: node.codeRefs ?? [],
      dependencies: [],
    })
  }, [diagram])

  const handleDrillDown = useCallback((pkgName: string) => {
    setDrilledPackage(pkgName)
    setSelectedNode(null)
  }, [])

  const handleBreadcrumb = useCallback((index: number) => {
    if (index === 0) {
      setDrilledPackage(undefined)
      setFocusPath(['架构总览'])
    }
  }, [])

  const handleViewChange = useCallback((newView: string) => {
    setView(newView)
    setDrilledPackage(undefined)
    setSelectedNode(null)
  }, [])

  return (
    <div className="arch-tutor-panel" style={styles.panel}>
      <div style={styles.header}>
        <div style={styles.headerTitle}>
          <span style={{ fontSize: '18px' }}>📚</span>
          <span style={{ fontWeight: 600, fontSize: '14px' }}>dsh 架构导师</span>
        </div>
        {onClose && (
          <button onClick={onClose} style={styles.closeBtn} title="关闭">×</button>
        )}
      </div>

      <div style={styles.toolbar}>
        <select
          value={view}
          onChange={(e) => handleViewChange(e.target.value)}
          style={styles.select}
        >
          {VIEWS.map(v => (
            <option key={v.value} value={v.value}>{v.icon} {v.label}</option>
          ))}
        </select>
        <button
          onClick={() => drilledPackage ? loadDrillDown(drilledPackage) : loadDiagram(view)}
          style={styles.toolbarBtn}
          title="刷新"
        >
          🔄
        </button>
      </div>

      <div style={styles.breadcrumbs}>
        {focusPath.map((crumb, i) => (
          <span key={i}>
            {i > 0 && <span style={{ color: '#94a3b8', margin: '0 4px' }}>›</span>}
            <button
              onClick={() => handleBreadcrumb(i)}
              style={{
                ...styles.crumb,
                fontWeight: i === focusPath.length - 1 ? 600 : 400,
              }}
            >
              {crumb}
            </button>
          </span>
        ))}
      </div>

      <div style={styles.canvasContainer}>
        {loading && (
          <div style={styles.loadingBox}>
            <div style={styles.spinner} />
            <div>正在分析 dsh 源码…</div>
          </div>
        )}
        {error && (
          <div style={styles.errorBox}>
            <div style={{ fontWeight: 600, marginBottom: '8px' }}>⚠️ 加载失败</div>
            <div style={{ fontSize: '12px', color: '#ef4444' }}>{error}</div>
            <button
              onClick={() => drilledPackage ? loadDrillDown(drilledPackage) : loadDiagram(view)}
              style={{ ...styles.toolbarBtn, marginTop: '12px' }}
            >
              重试
            </button>
          </div>
        )}
        {!loading && !error && diagram && (
          <MermaidRenderer
            chart={diagram.mermaid}
            nodeIds={diagram.graph.nodes.map(n => n.id)}
            onNodeClick={handleNodeClick}
          />
        )}
      </div>

      {selectedNode && (
        <NodeDetailCard
          details={selectedNode}
          onDrillDown={handleDrillDown}
          onClose={() => setSelectedNode(null)}
        />
      )}
    </div>
  )
}

function NodeDetailCard({
  details,
  onDrillDown,
  onClose,
}: {
  details: NodeDetails
  onDrillDown: (pkg: string) => void
  onClose: () => void
}) {
  const canDrill = details.kind === 'package' && details.id.startsWith('@deepseek-ai/dsh-')
  return (
    <div style={styles.detailCard}>
      <div style={styles.detailHeader}>
        <div>
          <span style={{ fontSize: '16px' }}>{kindIcon(details.kind)}</span>
          <span style={{ fontWeight: 600, marginLeft: '6px' }}>{details.label}</span>
          {details.ctxKey && (
            <span style={styles.ctxBadge}>ctx.{details.ctxKey}</span>
          )}
        </div>
        <button onClick={onClose} style={styles.closeBtn}>×</button>
      </div>

      {details.groupDescription && (
        <div style={styles.groupDesc}>{details.groupDescription}</div>
      )}

      {details.description && (
        <p style={styles.description}>{details.description}</p>
      )}

      {details.analogy && (
        <div style={styles.analogy}>
          <strong>💡 类比：</strong>{details.analogy}
        </div>
      )}

      {details.codeRefs.length > 0 && details.codeRefs[0] && (
        <div style={styles.codeRefs}>
          <strong>📂 代码：</strong>
          <code style={styles.codePath}>{details.codeRefs[0].path}</code>
        </div>
      )}

      {details.dependencies.length > 0 && (
        <div style={styles.depsSection}>
          <strong>依赖：</strong>
          <div style={styles.depChips}>
            {details.dependencies.slice(0, 12).map(d => (
              <span key={d} style={styles.depChip}>
                {d.replace('@deepseek-ai/dsh-', '')}
              </span>
            ))}
            {details.dependencies.length > 12 && (
              <span style={styles.depChip}>+{details.dependencies.length - 12}</span>
            )}
          </div>
        </div>
      )}

      <div style={styles.detailActions}>
        {canDrill && (
          <button onClick={() => onDrillDown(details.id)} style={styles.actionBtnPrimary}>
            🔍 深入此包
          </button>
        )}
        <button
          onClick={() => navigator.clipboard.writeText(details.id)}
          style={styles.actionBtn}
        >
          📋 复制包名
        </button>
      </div>
    </div>
  )
}

function kindIcon(kind: string): string {
  const icons: Record<string, string> = {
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
  return icons[kind] ?? '📄'
}

const styles: Record<string, React.CSSProperties> = {
  panel: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    background: 'var(--dsw-color-surface, #ffffff)',
    color: 'var(--dsw-color-text, #1e293b)',
    fontFamily: 'inherit',
    fontSize: '13px',
    overflow: 'hidden',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 14px',
    borderBottom: '1px solid var(--dsw-color-border, #e2e8f0)',
    flexShrink: 0,
  },
  headerTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  toolbar: {
    display: 'flex',
    gap: '8px',
    padding: '8px 14px',
    borderBottom: '1px solid var(--dsw-color-border, #e2e8f0)',
    flexShrink: 0,
  },
  select: {
    flex: 1,
    padding: '6px 10px',
    borderRadius: '6px',
    border: '1px solid var(--dsw-color-border, #cbd5e1)',
    background: 'var(--dsw-color-surface, #fff)',
    color: 'inherit',
    fontSize: '13px',
    cursor: 'pointer',
  },
  toolbarBtn: {
    padding: '6px 10px',
    borderRadius: '6px',
    border: '1px solid var(--dsw-color-border, #cbd5e1)',
    background: 'var(--dsw-color-surface, #fff)',
    cursor: 'pointer',
    fontSize: '14px',
    lineHeight: 1,
  },
  breadcrumbs: {
    padding: '6px 14px',
    fontSize: '12px',
    borderBottom: '1px solid var(--dsw-color-border, #f1f5f9)',
    flexShrink: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  crumb: {
    background: 'none',
    border: 'none',
    color: 'var(--dsw-color-text-secondary, #475569)',
    cursor: 'pointer',
    padding: '2px 4px',
    fontSize: '12px',
  },
  canvasContainer: {
    flex: 1,
    overflow: 'auto',
    padding: '12px',
    display: 'block',
    minHeight: 0,
  },
  loadingBox: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '12px',
    padding: '60px 20px',
    color: 'var(--dsw-color-text-secondary, #64748b)',
  },
  spinner: {
    width: '28px',
    height: '28px',
    border: '3px solid #e2e8f0',
    borderTopColor: '#3b82f6',
    borderRadius: '50%',
    animation: 'arch-tutor-spin 0.8s linear infinite',
  } as React.CSSProperties,
  errorBox: {
    padding: '24px',
    textAlign: 'center',
    color: '#ef4444',
  },
  detailCard: {
    borderTop: '2px solid var(--dsw-color-border, #e2e8f0)',
    padding: '12px 14px',
    maxHeight: '280px',
    overflowY: 'auto',
    flexShrink: 0,
    background: 'var(--dsw-color-surface-secondary, #f8fafc)',
  },
  detailHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: '8px',
  },
  ctxBadge: {
    marginLeft: '8px',
    padding: '2px 8px',
    borderRadius: '4px',
    background: '#fef3c7',
    color: '#92400e',
    fontSize: '11px',
    fontFamily: 'monospace',
    fontWeight: 500,
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: '20px',
    cursor: 'pointer',
    color: 'var(--dsw-color-text-tertiary, #94a3b8)',
    padding: '0 4px',
    lineHeight: 1,
  },
  groupDesc: {
    fontSize: '12px',
    color: 'var(--dsw-color-text-secondary, #64748b)',
    fontStyle: 'italic',
    marginBottom: '6px',
  },
  description: {
    margin: '0 0 8px 0',
    lineHeight: 1.5,
  },
  analogy: {
    padding: '8px 10px',
    background: '#fefce8',
    borderLeft: '3px solid #eab308',
    borderRadius: '0 4px 4px 0',
    marginBottom: '8px',
    fontSize: '12.5px',
    lineHeight: 1.5,
  },
  codeRefs: {
    fontSize: '12px',
    marginBottom: '8px',
  },
  codePath: {
    fontFamily: 'monospace',
    fontSize: '11px',
    color: '#3b82f6',
    marginLeft: '4px',
  },
  depsSection: {
    marginBottom: '10px',
  },
  depChips: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '4px',
    marginTop: '4px',
  },
  depChip: {
    padding: '2px 8px',
    borderRadius: '10px',
    background: '#e0e7ff',
    color: '#3730a3',
    fontSize: '11px',
  },
  detailActions: {
    display: 'flex',
    gap: '8px',
    marginTop: '8px',
  },
  actionBtnPrimary: {
    padding: '6px 14px',
    borderRadius: '6px',
    border: 'none',
    background: '#3b82f6',
    color: '#fff',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 500,
  },
  actionBtn: {
    padding: '6px 14px',
    borderRadius: '6px',
    border: '1px solid var(--dsw-color-border, #cbd5e1)',
    background: 'var(--dsw-color-surface, #fff)',
    cursor: 'pointer',
    fontSize: '12px',
  },
}
