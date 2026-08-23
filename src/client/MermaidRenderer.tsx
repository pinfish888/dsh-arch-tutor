import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { buildMermaidIdMap, extractMermaidId } from '../shared/mermaid-id'

let mermaidPromise: Promise<void> | null = null

function loadMermaid(): Promise<void> {
  if (mermaidPromise) return mermaidPromise
  mermaidPromise = new Promise((resolve, reject) => {
    if ((window as any).mermaid) {
      initMermaid((window as any).mermaid)
      resolve()
      return
    }
    const script = document.createElement('script')
    script.src = 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js'
    script.crossOrigin = 'anonymous'
    script.onload = () => {
      const mermaid = (window as any).mermaid
      if (!mermaid) {
        reject(new Error('mermaid not found after script load'))
        return
      }
      initMermaid(mermaid)
      resolve()
    }
    script.onerror = () => reject(new Error('failed to load mermaid from CDN'))
    document.head.appendChild(script)
  })
  return mermaidPromise
}

function initMermaid(mermaid: any): void {
  mermaid.initialize({
    startOnLoad: false,
    theme: 'base',
    securityLevel: 'strict',
    themeVariables: {
      primaryColor: '#eff6ff',
      primaryTextColor: '#1e293b',
      primaryBorderColor: '#3b82f6',
      lineColor: '#94a3b8',
      secondaryColor: '#f0fdf4',
      tertiaryColor: '#f8fafc',
      fontFamily: 'inherit',
      fontSize: '13px',
    },
  })
}

export interface MermaidRendererProps {
  /** Raw Mermaid syntax (may or may not include ```mermaid fences). */
  chart: string
  /** Original graph node IDs in display order, used for click lookup. */
  nodeIds?: readonly string[]
  /** Called with the ORIGINAL graph node id when a node is clicked. */
  onNodeClick?: (originalNodeId: string) => void
}

export function MermaidRenderer({ chart, nodeIds, onNodeClick }: MermaidRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [rendered, setRendered] = useState(false)
  const versionRef = useRef(0)

  // Build the reverse map once per chart/nodeIds change. The map lets us go
  // from the encoded Mermaid DOM id back to the original graph node id.
  const idMap = useMemo(
    () => buildMermaidIdMap(nodeIds ?? []),
    [nodeIds],
  )

  const doRender = useCallback(async () => {
    if (!chart) return
    const myVersion = ++versionRef.current
    const id = `arch-tutor-${Date.now()}-${Math.random().toString(36).slice(2)}`

    try {
      await loadMermaid()
      if (myVersion !== versionRef.current) return
      const mermaid = (window as any).mermaid
      const cleanChart = chart
        .replace(/^```mermaid\n?/, '')
        .replace(/```$/, '')
        .trim()
      const { svg, bindFunctions } = await mermaid.render(id, cleanChart)
      if (myVersion !== versionRef.current) return
      if (containerRef.current) {
        containerRef.current.innerHTML = svg
        // Let the SVG render at its natural size so text remains readable.
        // Mermaid sets width="100%" + max-width which squishes wide diagrams.
        const svgEl = containerRef.current.querySelector('svg')
        if (svgEl) {
          // Use the natural width from viewBox but allow the SVG to shrink
          // to fit the panel via max-width:100%. This keeps text at full
          // size when the panel is wide enough, and scales proportionally
          // otherwise instead of being squished by width:100%+max-width.
          const vb = svgEl.getAttribute('viewBox')
          if (vb) {
            const naturalWidth = parseFloat(vb.split(/\s+/)[2] ?? '0')
            if (naturalWidth > 0) {
              svgEl.style.width = `${naturalWidth}px`
              svgEl.style.maxWidth = '100%'
              svgEl.style.height = 'auto'
              svgEl.removeAttribute('height')
            }
          }
        }
        bindFunctions?.(containerRef.current)
        attachClickHandlers(containerRef.current, idMap, onNodeClick)
      }
      setError(null)
      setRendered(true)
    } catch (err) {
      if (myVersion === versionRef.current) {
        setError(err instanceof Error ? err.message : String(err))
      }
    }
  }, [chart, idMap, onNodeClick])

  useEffect(() => {
    doRender()
  }, [doRender])

  return (
    <div style={{ minWidth: '100%', display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}>
      {!rendered && !error && (
        <div className="arch-tutor-loading" style={{ padding: '40px 20px', color: '#64748b', fontSize: '13px' }}>
          正在生成图表…
        </div>
      )}
      {error && (
        <div className="arch-tutor-error" style={{ padding: '24px', textAlign: 'center', color: '#ef4444' }}>
          <div style={{ fontWeight: 600, marginBottom: '8px' }}>图表渲染失败</div>
          <pre style={{ fontSize: '11px', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: '#991b1b', background: '#fef2f2', padding: '8px', borderRadius: '4px', marginTop: '8px' }}>{error}</pre>
        </div>
      )}
      <div
        ref={containerRef}
        className="arch-tutor-diagram"
        style={{
          minWidth: '100%',
          display: rendered ? 'flex' : 'none',
          justifyContent: 'center',
        }}
      />
    </div>
  )
}

/**
 * Walk the rendered SVG and attach click handlers to every `.node` group.
 * Mermaid wraps each flowchart node in `<g class="node" id="flowchart-<enc>-N">`;
 * we extract `<enc>`, look it up in the reverse map, and emit the original id.
 */
function attachClickHandlers(
  root: HTMLElement,
  idMap: ReadonlyMap<string, string>,
  onNodeClick?: (originalId: string) => void,
): void {
  if (!onNodeClick) return
  root.querySelectorAll('.node').forEach((element) => {
    const el = element as HTMLElement
    const encoded = extractMermaidId(el.id)
    if (!encoded) return
    const original = idMap.get(encoded)
    if (!original) return
    el.style.cursor = 'pointer'
    el.addEventListener('click', (event) => {
      event.stopPropagation()
      onNodeClick(original)
    })
  })
}
