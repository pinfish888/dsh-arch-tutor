# 前端架构设计

## 概述

教学插件的 Client half（浏览器端）负责图表渲染、交互动画、状态管理和 UI 组合。遵循 dsh 的客户端架构规范：slot 系统、四层 props 分享、分层红线。

## 架构分层

参考 dsh 客户端的三层架构：

```
┌─────────────────────────────────────────────────┐
│         Presentation Components (插件包)          │
│  TeachingPanel, DiagramView, FlowView, QaCard   │
│  纯 props，无 ctx，无订阅逻辑                     │
├─────────────────────────────────────────────────┤
│         Render Machinery (ui-renderer)           │
│  slot 渲染、hooks 绑定、provide/inject           │
├─────────────────────────────────────────────────┤
│         Data Object Layer (runtime)              │
│  trace-store, diagram-store, RPC client         │
│  zustand/immer stores + SSE 处理                 │
└─────────────────────────────────────────────────┘
```

教学插件的代码主要在 **Presentation** 层和部分 **Data Object** 层。Render Machinery 由 dsh 的 `ui-renderer` 提供。

## 包结构

```
src/client/
├── index.ts                    # Client apply() 入口
├── invariant.ts
├── components/
│   ├── TeachingRoot.tsx        # 根组件，组织各 UI 位置
│   ├── TeachingPanel.tsx       # 右侧/底部面板容器
│   ├── DiagramView.tsx         # 通用图表容器
│   ├── ArchitectureDiagram.tsx # 架构图（Mermaid）
│   ├── RequestFlowView.tsx     # 请求流转图（Cytoscape）
│   ├── PluginTreeView.tsx      # 插件树（React Flow，后续）
│   ├── ConceptMindmap.tsx      # 概念脑图（React Flow，后续）
│   ├── NodeDetailCard.tsx      # 节点详情卡片
│   ├── FloatingWindow.tsx      # 可拖拽浮窗
│   ├── QaOverlay.tsx           # 划词问答浮层
│   ├── QaCard.tsx              # 单条问答卡片
│   ├── TraceTimeline.tsx       # 回放时间轴
│   ├── TraceControls.tsx       # 播放控制条
│   ├── DataInspector.tsx       # 数据检查面板
│   ├── WaterfallChain.tsx      # waterfall 链展开视图
│   ├── Toolbar.tsx             # 图工具栏
│   └── Breadcrumbs.tsx         # 钻取面包屑
├── renderers/
│   ├── MermaidRenderer.tsx     # Mermaid 渲染封装
│   ├── CytoscapeRenderer.tsx   # Cytoscape 渲染封装
│   ├── ReactFlowRenderer.tsx   # React Flow 渲染封装（后续）
│   └── DiagramFactory.tsx      # 根据类型选择渲染器
├── hooks/
│   ├── useTeachingRpc.ts       # RPC 调用
│   ├── useTraceStream.ts       # SSE 追踪流
│   ├── useAnswerStream.ts      # AI 回答流
│   ├── useDiagram.ts           # 图数据加载/刷新
│   └── useSelection.ts         # 节点选中状态
├── stores/
│   ├── diagram-store.ts        # 架构图状态
│   ├── trace-store.ts          # 请求追踪状态
│   ├── ui-store.ts             # UI 状态（面板开合、浮窗位置）
│   └── qa-store.ts             # 问答历史
├── styles/
│   ├── teaching.css            # 全局样式和 CSS 变量
│   └── *.module.css            # 各组件 CSS Modules
└── lib/
    ├── cytoscape-setup.ts      # Cytoscape 初始化、注册扩展
    ├── mermaid-setup.ts        # Mermaid 主题配置
    ├── animations.ts           # 共享动画定义
    ├── node-styles.ts          # 节点样式映射
    └── formatters.ts           # 数据格式化工具
```

## Slot 注册

Client half 的 `apply()` 注册所有 UI 入口：

```typescript
// src/client/index.ts
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client'

export const inject = ['slots', 'sessions', 'rpc']

export function apply(ctx: ClientContext): void {
  // 右侧面板的教学标签
  ctx.slots.inject('details', () =>
    ctx.slots.register(
      { name: 'details.teaching', scope: 'session' },
      TeachingPanel
    )
  )

  // 浮窗（问答等）
  ctx.effect(() => {
    const dispose = ctx.slots.register(
      { name: 'shell.overlay', scope: 'root' },
      TeachingOverlay
    )
    return dispose
  })

  // Trajectory 旁的教学视角
  // 注册到 conversation.view slot
  ctx.slots.inject('conversation.view', () =>
    ctx.slots.register(
      { name: 'conversation.view.teaching', scope: 'session' },
      TeachingViewTab
    )
  )

  // Conversation Node Definition（如果需要在对话中插入教学节点）
  // ctx.conversationEvents.register(teachingNodeDefinition)
}
```

> **注意**：具体 slot 名称需要根据 dsh ui-conversation 和 ui-layout 实际声明的 slot 确定。MVP 可能主要使用 `shell.overlay`，后续再 slot 化到具体位置。

## 状态管理

遵循 dsh 的 store 模式：使用 zustand + immer，通过 `createXxxStore()` 工厂创建，通过 `props.useStore` / `props.actions` 访问。

### Diagram Store

```typescript
// stores/diagram-store.ts
interface DiagramState {
  currentView: string
  focusPath: string[]           // 钻取面包屑
  graph: GraphModel | null
  mermaidSource: string | null
  loading: boolean
  error: string | null
  selectedNodeId: string | null
  modelGenerated: boolean       // 是否为 AI 生成的图
}

interface DiagramActions {
  loadView(view: string, focus?: string): Promise<void>
  drillDown(nodeId: string): Promise<void>
  drillUp(): Promise<void>
  refreshWithModel(instruction: string): Promise<void>
  selectNode(nodeId: string | null): void
  reset(): void
}

const createDiagramStore = () => {
  // zustand create with immer middleware
  // 通过 RPC 调用 host 的 teaching.getArchitectureGraph()
}
```

### Trace Store

```typescript
// stores/trace-store.ts
interface TraceState {
  active: boolean
  currentTurn: number | null
  events: TraceEvent[]
  nodeStates: Map<string, NodeStatus>
  edgeStates: Map<string, EdgeStatus>
  waterfallChains: Map<string, WaterfallChainState>
  playback: {
    mode: 'live' | 'paused' | 'replay'
    position: number            // 事件索引
    speed: number
  }
  dataInspector: {
    open: boolean
    nodeId: string | null
    data: unknown
  }
}

interface TraceActions {
  start(sessionId: string): void
  stop(): void
  handleLiveEvent(msg: TraceClientMessage): void
  pause(): void
  resume(): void
  seek(position: number): void
  stepForward(): void
  stepBackward(): void
  setSpeed(speed: number): void
  inspectNode(nodeId: string): void
  closeInspector(): void
}
```

### UI Store

管理面板开合、浮窗位置等跨组件 UI 状态：

```typescript
interface UiState {
  sidebarOpen: boolean
  sidebarTab: 'architecture' | 'plugins' | 'concepts'
  bottomPanelOpen: boolean
  bottomPanelTab: 'flow' | 'events' | 'console'
  floatingWindows: FloatingWindowState[]
  activeTraceSessionId: string | null
}
```

## 渲染器封装

### MermaidRenderer

```tsx
// renderers/MermaidRenderer.tsx
import mermaid from 'mermaid'

// 初始化一次
mermaid.initialize({
  startOnLoad: false,
  theme: 'base',
  themeVariables: {
    // 映射 dsh 的 --dsw-* token
    primaryColor: 'var(--dsw-color-surface)',
    primaryTextColor: 'var(--dsw-color-text)',
    primaryBorderColor: 'var(--dsw-color-border)',
    lineColor: 'var(--dsw-color-text-tertiary)',
    // ...
  },
  securityLevel: 'strict',
})

export function MermaidRenderer({
  chart,
  onNodeClick,
}: {
  chart: string
  onNodeClick?: (nodeId: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current || !chart) return
    const id = `mermaid-${crypto.randomUUID()}`
    mermaid.render(id, chart).then(({ svg }) => {
      ref.current!.innerHTML = svg
      // 绑定节点点击
      ref.current!.querySelectorAll('.node').forEach(node => {
        node.addEventListener('click', () => {
          onNodeClick?.(node.id)
        })
      })
    })
  }, [chart])

  return <div ref={ref} className={styles.mermaidContainer} />
}
```

**动态 import**：Mermaid 不打包进主 bundle，在需要时才加载：

```typescript
// DiagramFactory.tsx
const MermaidRenderer = lazy(() =>
  import('./MermaidRenderer').then(m => ({ default: m.MermaidRenderer }))
)
```

### CytoscapeRenderer

```tsx
// renderers/CytoscapeRenderer.tsx
import cytoscape from 'cytoscape'
import dagre from 'cytoscape-dagre'

cytoscape.use(dagre)

export function CytoscapeRenderer({
  elements,
  stylesheet,
  layout,
  onNodeClick,
  onEdgeClick,
  cyRef,  // 暴露 cy 实例给父组件做命令式操作
}: CytoscapeProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const cyInstanceRef = useRef<cytoscape.Core | null>(null)

  useEffect(() => {
    if (!containerRef.current) return
    const cy = cytoscape({
      container: containerRef.current,
      elements: [],
      style: stylesheet,
      layout: { name: 'dagre', rankDir: 'TB' },
      minZoom: 0.3,
      maxZoom: 3,
    })
    cyInstanceRef.current = cy
    cyRef?.(cy)

    cy.on('tap', 'node', e => onNodeClick?.(e.target.id()))
    cy.on('tap', 'edge', e => onEdgeClick?.(e.target.id()))

    return () => cy.destroy()
  }, [])

  // 元素更新（不重建实例）
  useEffect(() => {
    const cy = cyInstanceRef.current
    if (!cy) return
    cy.batch(() => {
      // diff 并更新元素
    })
  }, [elements])

  return <div ref={containerRef} className={styles.cytoscapeContainer} />
}
```

**动画控制**：通过 cy 实例命令式操作：

```typescript
// 高亮节点
cy.$(`#${nodeId}`).addClass('active')

// 边流动画（通过 CSS class + CSS 动画）
cy.$(`#${edgeId}`).addClass('flowing')

// 节点入场
cy.$(`#${nodeId}`).animate({ style: { opacity: 1 } }, { duration: 300 })
```

### Cytoscape 样式表

```typescript
const teachingStylesheet: cytoscape.Stylesheet[] = [
  {
    selector: 'node',
    style: {
      'background-color': 'var(--dsw-color-surface)',
      'border-color': 'var(--dsw-color-border)',
      'border-width': 2,
      'label': 'data(label)',
      'color': 'var(--dsw-color-text)',
      'font-size': '12px',
      'text-valign': 'bottom',
      'text-margin-y': 8,
      'width': 40,
      'height': 40,
      'padding': 8,
    }
  },
  {
    selector: 'node.active',
    style: {
      'background-color': 'var(--dsw-color-accent)',
      'border-color': 'var(--dsw-color-accent)',
      'border-width': 3,
      // 脉冲动画通过 CSS 类实现
    }
  },
  {
    selector: 'node.completed',
    style: {
      'background-color': 'var(--dsw-color-success)',
      'border-color': 'var(--dsw-color-success)',
    }
  },
  {
    selector: 'node.error',
    style: {
      'background-color': 'var(--dsw-color-danger)',
      'border-color': 'var(--dsw-color-danger)',
    }
  },
  {
    selector: 'edge',
    style: {
      'width': 2,
      'line-color': 'var(--dsw-color-border)',
      'target-arrow-color': 'var(--dsw-color-border)',
      'target-arrow-shape': 'triangle',
      'curve-style': 'bezier',
    }
  },
  {
    selector: 'edge.flowing',
    style: {
      'line-color': 'var(--dsw-color-accent)',
      'target-arrow-color': 'var(--dsw-color-accent)',
      'width': 3,
      // 流动效果通过 line-gradient 动画或 overlay
    }
  },
]
```

## 划词问答实现

```tsx
// components/QaOverlay.tsx
export function QaOverlay() {
  const [selection, setSelection] = useState<TextSelection | null>(null)
  const [windows, setWindows] = useState<QaWindow[]>([])

  // 监听文本选择
  useEffect(() => {
    const handleMouseUp = () => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) {
        setSelection(null)
        return
      }
      const text = sel.toString().trim()
      if (text.length < 2) return
      const range = sel.getRangeAt(0).getBoundingClientRect()
      setSelection({ text, x: range.x, y: range.y + range.height })
    }
    document.addEventListener('mouseup', handleMouseUp)
    return () => document.removeEventListener('mouseup', handleMouseUp)
  }, [])

  const askQuestion = async (text: string, context?: NodeContext) => {
    const windowId = crypto.randomUUID()
    // 打开浮窗
    setWindows(w => [...w, { id: windowId, question: text, answer: '', loading: true }])
    // 流式获取回答
    const stream = await teachingRpc.askQuestion({ text, context })
    for await (const chunk of stream) {
      setWindows(w => w.map(win =>
        win.id === windowId ? { ...win, ...applyChunk(win, chunk) } : win
      ))
    }
  }

  return (
    <>
      {selection && (
        <SelectionToolbar
          x={selection.x}
          y={selection.y}
          onExplain={() => askQuestion(selection.text)}
          onAskCustom={() => /* 打开输入框 */}
        />
      )}
      {windows.map(win => (
        <FloatingWindow key={win.id} {...win} />
      ))}
    </>
  )
}
```

### Markdown 渲染

AI 回答包含 Markdown 和 Mermaid 代码块。需要一个 Markdown 渲染器：
- dsh 可能已有 Markdown 渲染（文档站用 VitePress）
- 客户端可使用 `react-markdown` + `remark-gfm`
- Mermaid 代码块替换为 `MermaidRenderer`
- 代码块使用语法高亮（如 `shiki` 或 `prism`）

## 实时动画调度

请求追踪的动画需要平滑且不阻塞 UI：

```typescript
// lib/trace-animator.ts
class TraceAnimator {
  private cy: cytoscape.Core
  private queue: AnimationFrame[] = []
  private rafId: number | null = null

  // 从 trace store 的事件批量调度动画
  scheduleEvents(events: TraceEvent[]) {
    for (const event of events) {
      const frames = this.eventToFrames(event)
      this.queue.push(...frames)
    }
    if (this.rafId === null) this.tick()
  }

  private tick = () => {
    const now = performance.now()
    // 处理到期动画帧
    while (this.queue.length > 0 && this.queue[0].time <= now) {
      const frame = this.queue.shift()!
      this.applyFrame(frame)
    }
    if (this.queue.length > 0) {
      this.rafId = requestAnimationFrame(this.tick)
    } else {
      this.rafId = null
    }
  }
}
```

**节流策略**：
- 高频 chunk 事件不在到达时立即动画，而是在 store 中累积
- 使用 `requestAnimationFrame` 合并到浏览器渲染帧
- 节点状态变化使用 CSS transition，而非 JS 动画（更流畅）

## 响应式与主题

- 所有颜色使用 `var(--dsw-*)` CSS 变量，自动支持暗色/亮色主题
- 图表尺寸使用 ResizeObserver 自适应容器
- 浮窗位置在窗口 resize 时约束在视口内
- 移动端（<800px）面板全屏覆盖

## 构建配置

### tsdown client bundle

```typescript
// tsdown.config.ts
import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: ['src/index.ts', 'src/client/index.ts'],
  format: 'esm',
  dts: true,
  clean: true,
  external: [
    // dsh 平台模块（由 shell 提供）
    'react',
    'react-dom',
    '@deepseek-ai/cordis',
    '@deepseek-ai/dsh-client-runtime',
    '@deepseek-ai/dsh-client-ui-slots',
    '@deepseek-ai/dsh-client-ui-primitives',
  ],
})
```

### dsh.client manifest

在 `package.json` 中声明：

```json
{
  "dsh": {
    "client": {
      "platform": "web",
      "inject": ["@deepseek-ai/dsh-client-runtime"],
      "external": []
    }
  }
}
```

Mermaid 和 Cytoscape 打包进 client bundle（普通 dependency），React 等通过 platform 外部化。

## 性能预算

| 指标 | 目标 |
|---|---|
| Client bundle (gzipped) | < 600KB（含 Cytoscape，不含懒加载 Mermaid） |
| 首屏教学面板加载 | < 200ms（面板空壳） |
| Mermaid 图渲染（50 节点） | < 500ms |
| Cytoscape 实时事件处理 | < 16ms/帧（保持 60fps） |
| 浮窗打开动画 | 60fps |
| 内存占用（追踪 1000 事件） | < 50MB |

## 测试

遵循 dsh 客户端测试规范：
- 组件测试：vitest + @testing-library/react + jsdom
- 直接传 props 测试，不依赖渲染框架
- 断言用户可见行为，非 class name
- 覆盖率：100% per-file gate

```typescript
// 示例：MermaidRenderer 测试
describe('MermaidRenderer', () => {
  it('renders mermaid chart', async () => {
    const { container } = render(
      <MermaidRenderer chart="flowchart TB\n  A-->B" />
    )
    // 等待 SVG 渲染
    await waitFor(() => {
      expect(container.querySelector('svg')).toBeTruthy()
    })
  })
})
```
