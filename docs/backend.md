# 后端架构设计

## 概述

教学插件的 Host half（Node.js 端）负责：源码静态分析、Cordis 运行时自省、图数据生成、请求流追踪、教学 subagent 管理。作为标准 Cordis 插件运行在 dsh 进程内。

## 服务结构

### TeachingService（主服务）

```typescript
// ctx.teaching
class TeachingService extends Service {
  constructor(ctx: Context) {
    super(ctx, 'teaching')
  }

  // 架构图
  async getArchitectureGraph(view: string, focus?: string): Promise<GraphModel>
  async getDiagram(type: DiagramType, options?: DiagramOptions): Promise<DiagramResult>
  async refreshDiagram(currentGraph: GraphModel, instruction: string): Promise<DiagramResult>

  // 请求追踪
  startTrace(sessionId: SessionId): TraceSession
  stopTrace(sessionId: SessionId): void
  getTrace(sessionId: SessionId, turn?: number): TraceData | undefined
  subscribeTrace(sessionId: SessionId): AsyncIterable<TraceClientMessage>

  // AI 问答
  async *askQuestion(request: QuestionRequest): AsyncIterable<AnswerChunk>
  async *explainNode(nodeId: string, context?: NodeContext): AsyncIterable<AnswerChunk>

  // 代码引用
  async getCodeSnippet(ref: CodeReference, lines?: number): Promise<string>
  async searchCode(query: string): Promise<SearchResult[]>
}
```

### 模块组成

```
src/host/
├── teaching-service.ts      # 主服务，RPC 入口
├── source-analyzer.ts       # 源码静态分析
├── runtime-inspector.ts     # Cordis 运行时自省
├── diagram-engine.ts        # 图模型生成与转换
├── mermaid-emitter.ts       # GraphModel → Mermaid 文本
├── request-tracer.ts        # 请求流事件追踪
├── trace-builder.ts         # Trace 事件累积与时间线构建
├── subagent.ts              # 教学 subagent 生命周期
├── teaching-tools.ts        # subagent 使用的工具
├── doc-reader.ts            # 文档读取与解析
└── types.ts                 # 内部类型
```

## 源码分析器（SourceAnalyzer）

### 职责

解析 dsh 源码仓库，提取架构信息。

### 分析目标

需要定位 dsh 源码根目录。策略：
1. 从 `process.argv[1]` 推导（dsh CLI 启动时）
2. 从已加载包的 `require.resolve` 路径推导
3. 配置项 `dshSourcePath`（用户显式指定）
4. 开发模式：`process.cwd()` 指向 dsh 仓库

### 分析内容

**包清单扫描**：
- 读取 `packages/*/*/package.json`
- 提取包名、版本、dependencies、`dsh.client` manifest
- 读取 `packages/bundle/*/cordis.patch.yml` 获取实际插件组合

**TypeScript AST 分析**：

使用 TypeScript Compiler API：

```typescript
import ts from 'typescript'

class SourceAnalyzer {
  private program: ts.Program
  private packageIndex: Map<string, PackageInfo>

  analyzeProject(dshRoot: string): AnalysisResult {
    const configPath = ts.findConfigFile(dshRoot, ts.sys.fileExists, 'tsconfig.json')
    // ... 创建 Program，遍历源文件
  }

  // 提取 Service 定义：class XxxService extends Service
  extractServices(): ServiceInfo[]

  // 提取事件声明：interface XxxEventMap + declare module
  extractEvents(): EventInfo[]

  // 提取 ctx key：interface Context { xxx: XxxService }
  extractContextKeys(): ContextKeyInfo[]

  // 提取工具定义：defineTool(...) 调用
  extractTools(): ToolInfo[]

  // 提取 ConversationNodeDefinition 注册
  extractConversationNodes(): NodeDefinitionInfo[]

  // 提取 import/export 关系
  extractModuleGraph(): ModuleGraph

  // 提取类继承/实现关系
  extractClassRelations(): ClassRelation[]
}
```

**AST 遍历关键点**：

1. **Service 发现**：
   - 查找继承 `Service` 的 class 声明
   - 查找 `ctx.reflect.provide('key', instance)` 调用
   - 查找 `declare module '@deepseek-ai/cordis' { interface Context { ... } }`

2. **事件发现**：
   - 查找 `interface XxxEventMap` 和 `interface SessionEventMap`
   - 查找 `ctx.on('event-name', ...)` 调用（消费方）
   - 查找 `ctx.emit('event-name', ...)` / `ctx.waterfall(...)` / `ctx.parallel(...)` / `ctx.serial(...)` 调用（生产方）
   - JSDoc 中的 `@mode` 标签

3. **工具发现**：
   - 查找 `defineTool({...})` 调用
   - 或 `ctx.tools.register(...)` 调用

4. **插件发现**：
   - 查找 `export function apply(ctx: Context)` 或 `export default class extends Service`
   - 读取 `inject` 导出数组
   - 读取 `Config` 导出接口

**性能**：
- 启动时全量分析一次（约 2-5 秒，可接受）
- 结果缓存于内存
- 可选文件监听（chokidar）做增量更新（MVP 不做）

## 运行时自省（RuntimeInspector）

### 职责

从当前运行的 Cordis 实例获取真实状态，补充静态分析无法获取的信息。

### 可获取的信息

```typescript
class RuntimeInspector {
  constructor(private ctx: Context) {}

  // 获取所有已注册的插件条目
  getPluginEntries(): PluginEntryInfo[] {
    // 遍历 ctx.registry 或内部 entries
    // 返回：id, name, config, disabled 状态, 依赖
  }

  // 获取所有已挂载的服务
  getActiveServices(): ServiceInfo[] {
    // 遍历 ctx 上的所有 key
    // 检查服务是否活跃
  }

  // 获取特定服务的事件监听器
  getEventListeners(event: string): ListenerInfo[] {
    // 注意：Cordis 可能不公开监听器列表
    // 需要使用内部 API 或 monkey-patch
  }

  // 获取当前 agent preset 组合
  getCurrentPreset(): PresetInfo | undefined {
    return this.ctx.agentPresets?.currentSelection()
  }

  // 获取已注册的工具
  getRegisteredTools(sessionId?: SessionId): ToolDefinition[] {
    // 通过 ctx.tools 注册表
  }

  // 获取会话信息
  getSessionInfo(sessionId: SessionId): SessionInfo {
    const session = this.ctx.sessions.get(sessionId)
    return {
      eventCount: session.events.length,
      turns: session.turns?.size,
      // ...
    }
  }
}
```

### 注意事项

1. **Cordis 内部 API 稳定性**：vendor 的 Cordis 版本可能有不公开的 API。需要：
   - 优先使用公开 API
   - 对内部 API 的访问做防御性检查（存在才调用）
   - 记录哪些功能依赖内部 API

2. **作用域（Scope）**：
   - Host 级服务 vs Agent 级服务（isolate realm）
   - 教学插件需要能看到特定 agent 的作用域
   - 通过 `ctx.agents.get(id)?.ctx` 获取 agent 作用域

3. **性能**：
   - 运行时自省操作轻量（读取已存在的注册表）
   - 但遍历大量监听器时需要节流

## 图引擎（DiagramEngine）

### 统一 GraphModel

所有图生成都先产出统一的 `GraphModel`（定义见 [architecture-diagrams.md](features/architecture-diagrams.md)），再由 emitter 转为渲染格式。

### 图组装流程

```typescript
class DiagramEngine {
  constructor(
    private sourceAnalyzer: SourceAnalyzer,
    private runtimeInspector: RuntimeInspector,
    private docReader: DocReader,
  ) {}

  async buildGraph(view: string, focus?: string): Promise<GraphModel> {
    const [staticData, runtimeData, docData] = await Promise.all([
      this.sourceAnalyzer.getAnalysis(),
      this.runtimeInspector.snapshot(),
      this.docReader.getDocs(),
    ])

    const assembler = this.getAssembler(view)
    return assembler.assemble({ staticData, runtimeData, docData, focus })
  }
}
```

### 视图组装器（View Assembler）

每种架构视角有一个 assembler：

- `PackageArchitectureAssembler` — 包架构图
- `TurnSequenceAssembler` — 时序图
- `ClassHierarchyAssembler` — 类图
- `DataFlowAssembler` — 数据流图
- `CapabilitySeamAssembler` — 能力接缝图
- `StateMachineAssembler` — 状态机图
- `PluginTreeAssembler` — 插件树

每个 assembler 实现：

```typescript
interface GraphAssembler {
  view: string
  assemble(input: AssemblerInput): GraphModel
}
```

### Mermaid Emitter

```typescript
class MermaidEmitter {
  emit(graph: GraphModel, type: MermaidDiagramType): string {
    switch (type) {
      case 'flowchart': return this.flowchart(graph)
      case 'sequence': return this.sequence(graph)
      case 'class': return this.classDiagram(graph)
      case 'state': return this.stateDiagram(graph)
    }
  }

  private flowchart(graph: GraphModel): string {
    // 生成 flowchart TB/LR 语法
    // 处理 subgraph（分组）
    // 处理边标签和样式
  }

  private applyTheme(mermaid: string): string {
    // 添加 init 配置匹配 dsh 主题
    // %%{init: {'theme': 'base', 'themeVariables': {...}}}%%
  }
}
```

### 模型生成的图验证

当教学 subagent 生成 Mermaid/GraphModel 时：

1. **语法验证**：尝试用 mermaid parser 解析
2. **节点验证**：检查引用的代码路径是否存在
3. **安全过滤**：移除任何可能包含恶意内容的部分（mermaid 本身不执行 JS）
4. **来源标记**：模型生成的图标注"AI 生成，可能不准确"

## 请求追踪器（RequestTracer）

### 追踪会话管理

```typescript
interface TraceSession {
  sessionId: SessionId
  turns: Map<number, TurnTrace>
  active: boolean
  startedAt: number
}

interface TurnTrace {
  turn: number
  startedAt: number
  endedAt?: number
  events: TraceEvent[]
  nodes: Map<string, NodeState>
  edges: Map<string, EdgeState>
  waterfallChains: Map<string, WaterfallChainState>
}
```

### 事件监听注册

追踪器需要在 agent 作用域内注册监听器：

```typescript
class RequestTracer {
  private traces = new Map<SessionId, TraceSession>()
  private listeners = new Map<SessionId, Disposer>()

  attachToAgent(agent: Agent) {
    const ctx = agent.ctx
    const disposers: (() => void)[] = []

    // 持久会话事件
    disposers.push(ctx.on('session/event', (event) => {
      this.recordSessionEvent(agent.id, event)
    }))

    // agent 生命周期事件
    disposers.push(ctx.on('agent/pre-step', async (payload, next) => {
      const chainId = `pre-step:${payload.turn}:${payload.step}`
      this.startWaterfall(agent.id, chainId, payload)
      const result = await next()
      this.endWaterfall(agent.id, chainId, result)
      return result
    }))

    disposers.push(ctx.on('agent/request', async (payload, next) => {
      const chainId = `request:${payload.turn}:${payload.step}`
      this.startWaterfall(agent.id, chainId, payload)
      const config = await next()
      this.endWaterfall(agent.id, chainId, { modified: true, config })
      return config
    }))

    // 工具流水线
    disposers.push(ctx.on('tools/pre-execute', async (payload, next) => {
      this.recordToolStage(agent.id, 'pre-execute', payload)
      return next()
    }))
    // ... tools/execute, tools/post-execute

    this.listeners.set(agent.id, () => disposers.forEach(d => d()))
  }
}
```

### 事件到图节点的映射

追踪器维护一个状态机，将事件映射为图更新：

| 事件 | 图操作 |
|---|---|
| `turn/start` | 添加 Turn 节点，高亮 |
| `agent/inbox/claimed` | Inbox → PreStep 边激活 |
| `agent/pre-step` start | PreStep 节点 active，展开 waterfall 链 |
| PreStep reject | PreStep 节点 skipped，Turn 节点 completed |
| PreStep enter | PreStep → Step 边激活 |
| `step/start` | Step 节点 active |
| `agent/request` start | Request 节点 active |
| `agent/request` end | Request → LLM 边激活 |
| `assistant/chunk` | LLM 节点 streaming，粒子动画 |
| `assistant/message` | LLM → Assistant 边激活，Assistant 节点出现 |
| `tool/call` | Assistant → Tool 边激活，Tool 节点 active |
| `tool/result` | Tool → Step 边激活，Tool 节点 completed |
| `step/end` | Step 节点 completed |
| `turn/end` | 所有节点 completed |

### SSE 推送

通过 dsh 的 SSE 通道推送追踪事件。需要定义一个 Remote 或使用已有的事件通道：

```typescript
// 方案：通过 session/event 的扩展或独立 SSE
// dsh 的 web-runtime 已有 /api/sse 端点
// 教学插件可以通过 api-remotes 注册新的推送类型
```

**选项 A：复用 session/event SSE**
- 教学追踪事件不进入会话日志（非持久）
- 但可以通过独立的 SSE channel 推送
- 需要确认 dsh 是否支持自定义 SSE 事件类型

**选项 B：独立 SSE endpoint**
- 在 dsh webserver 上注册新路由 `/api/teaching/trace/:sessionId`
- 教学插件自己管理 SSE 连接
- 更独立，但需要处理认证和信任

**建议 MVP 使用方案 B**，更独立可控。

## 教学 Subagent

### 创建策略

教学插件按需创建 subagent，而不是启动时就创建：

```typescript
class TeachingSubagentManager {
  private subagents = new Map<string, AgentHandle>()

  async getOrCreate(systemPrompt?: string): Promise<Agent> {
    // 每个浏览器会话/标签页复用一个 subagent
    // 超时（如 5 分钟无活动）自动销毁
  }

  async ask(question: QuestionRequest): AsyncIterable<AnswerChunk> {
    const agent = await this.getOrCreate()
    // agent.send() / agent.inject()
    // 监听 assistant/chunk 流式返回
  }

  private buildSystemPrompt(): string {
    return `
你是 DSH（DeepSeek Harness）教学助手。你的任务是帮助用户理解 dsh 的架构和工作原理。

## 你的知识来源
1. dsh 源码（通过 read_source 工具读取）
2. dsh 文档（通过 read_doc 工具读取）
3. 运行时状态（通过 list_plugins、get_session_info 等工具获取）

## 回答规则
- 准确：所有陈述必须有源码或文档依据，不要编造
- 简洁：先给一句话答案，再展开细节
- 类比：对复杂概念使用生活化类比
- 图表：合适时生成 Mermaid 图表
- 代码：引用代码时给出文件路径和行号
- 中文回答

## 图表生成
当需要生成或更新图表时，调用 generate_diagram 工具。
支持的图类型：flowchart, sequence, classDiagram, stateDiagram.
`
  }
}
```

### Subagent 工具

教学 subagent 需要注册一组工具来获取信息：

```typescript
// read_source: 读取 dsh 源码文件
{
  name: 'read_source',
  description: 'Read a source file from the dsh repository',
  parameters: { path: 'string', startLine: 'number?', endLine: 'number?' },
  execute: async ({ path, startLine, endLine }) => {
    return this.sourceAnalyzer.readFile(path, startLine, endLine)
  }
}

// search_code: 搜索代码
{
  name: 'search_code',
  description: 'Search for code patterns in dsh source',
  parameters: { query: 'string', glob: 'string?' },
  execute: async ({ query }) => { /* grep */ }
}

// list_packages: 列出所有包
{
  name: 'list_packages',
  description: 'List all packages in dsh',
  execute: () => this.sourceAnalyzer.listPackages()
}

// get_package_info: 获取包详情
{
  name: 'get_package_info',
  parameters: { name: 'string' },
  execute: ({ name }) => this.sourceAnalyzer.getPackageInfo(name)
}

// list_runtime_plugins: 列出运行时插件
{
  name: 'list_runtime_plugins',
  execute: () => this.runtimeInspector.getPluginEntries()
}

// get_event_info: 获取事件信息
{
  name: 'get_event_info',
  parameters: { eventName: 'string' },
  execute: ({ eventName }) => this.sourceAnalyzer.getEventInfo(eventName)
}

// generate_diagram: 生成图表
{
  name: 'generate_diagram',
  description: 'Generate a Mermaid diagram. Returns diagram text.',
  parameters: {
    type: 'flowchart|sequence|classDiagram|stateDiagram',
    spec: 'string (natural language description of what to show)'
  },
  execute: async ({ type, spec }) => {
    // subagent 自己在回答中生成 Mermaid 文本
    // 这个工具主要是告诉系统可以输出图表
    return { type, hint: 'Include a ```mermaid code block in your response' }
  }
}
```

### 回答处理

Subagent 的回答是流式文本。Host 需要：

1. 检测 Markdown 中的 ` ```mermaid ` 代码块
2. 提取 Mermaid 文本，验证语法
3. 将回答分段（文本段 + 图表段）
4. 通过 SSE 流式推送到客户端：

```typescript
type AnswerChunk =
  | { type: 'text-delta'; text: string }
  | { type: 'diagram-start'; diagramType: string }
  | { type: 'diagram-content'; mermaid: string }
  | { type: 'diagram-end'; valid: boolean }
  | { type: 'sources'; refs: CodeReference[] }
  | { type: 'done' }
  | { type: 'error'; message: string }
```

### 不干扰主会话

教学 subagent：
- 使用独立的 SessionId（`teaching-${uuid}`）
- 不注入到用户当前会话
- 不写主会话日志
- 模型可见的只有用户问题 + 教学系统提示 + 工具结果
- 教学对话历史在教学 subagent 自己的会话中保留（上下文连续性）

## RPC 接口定义

Host 向 Client 暴露的 RPC（通过 dsh 的 api-remotes 机制）：

```typescript
// 教学插件 Remote 接口
interface TeachingRemote {
  // 架构图
  getArchitectureGraph(view: string, focus?: string): Promise<GraphModel>
  getMermaidDiagram(type: string, options?: unknown): Promise<string>
  getCodeSnippet(ref: CodeReference): Promise<{ content: string; language: string }>

  // AI 问答（SSE 流式）
  askQuestion(request: QuestionRequest): Promise<ReadableStream<AnswerChunk>>
  explainNode(nodeId: string, graphContext?: unknown): Promise<ReadableStream<AnswerChunk>>

  // 请求追踪
  getTrace(sessionId: string, turn?: number): Promise<TraceData>
  subscribeTrace(sessionId: string): Promise<ReadableStream<TraceClientMessage>>

  // 插件树
  getPluginTree(): Promise<PluginTreeNode[]>
  getPluginDetails(pluginId: string): Promise<PluginDetails>
}
```

需要确认 dsh 的 api-remotes 如何注册和使用 SSE 流式响应。参考 `@deepseek-ai/dsh-api-remotes` 的模式。

## 配置项

教学插件的 Cordis 配置：

```typescript
interface TeachingConfig {
  /** dsh 源码路径，默认自动检测 */
  dshSourcePath?: string
  /** 是否启用请求追踪（默认 true） */
  tracing: boolean
  /** 教学 subagent 使用的模型 */
  model: string
  /** 教学 subagent 的 system prompt 附加内容 */
  additionalInstructions?: string
  /** 源码分析缓存 TTL（毫秒，0=不缓存） */
  cacheTtl: number
  /** 默认展示的架构视角 */
  defaultView: string
}
```

## 插件注册（cordis.yml）

```yaml
- id: teaching
  name: '@your-org/dsh-teaching-plugin'
  config:
    tracing: true
    model: deepseek-chat
    cacheTtl: 300000
    defaultView: package-architecture
```

## 不变量与约束

1. **只读源码**：教学插件不修改 dsh 源码或配置
2. **不影响主会话**：教学 subagent 的活动不进入主会话日志，不消耗主会话的 token 配额
3. **可卸载**：所有注册（事件监听、RPC、SSE 路由）通过 `ctx.effect()` 管理，插件卸载时完全清理
4. **优雅降级**：源码路径找不到时，仅使用运行时自省 + 文档；AI 模型不可用时，展示静态图
5. **性能边界**：源码分析在启动时异步进行，不阻塞 dsh 启动；请求追踪使用事件缓冲，不增加主循环延迟
