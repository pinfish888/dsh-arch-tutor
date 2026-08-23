# DSH Teaching Plugin — 整体架构设计

> 一个嵌入 DeepSeek Harness (dsh) 的可视化教学插件，通过动态图表、实时请求追踪和 AI 问答帮助开发者理解 dsh 的插件架构和运行机制。

## 愿景

让初学者能在 10 分钟内通过交互式图表理解 dsh 的核心架构，让插件开发者能实时观察一次模型请求如何在插件间流转，让任何人都能在图上的任意节点划词提问并获得基于源码的准确回答。

## 核心设计原则

1. **dsh 原生**：作为标准 Cordis 插件实现，复用 dsh 的服务、事件和 UI slot 系统，不 hack 内核
2. **三层理解**：运行时自省（真实状态）+ 静态分析（代码结构）+ 文档元数据（语义解释），模型负责综合
3. **图即界面**：所有图表可交互、可钻取、可被模型动态刷新
4. **渐进式披露**：从高层概览到代码细节，层层递进，不在一张图里塞所有信息
5. **教学类比**：每个核心概念配一个通俗易懂的类比（如"Cordis 上下文就像餐厅的后厨——每个插件是一个工位，服务是传菜口，事件是叫号铃"）

## 目标用户

| 用户 | 需求 | 核心功能 |
|---|---|---|
| dsh 新手 | 理解整体架构和核心概念 | 架构图、概念脑图、类比说明 |
| 插件开发者 | 调试请求、理解插件依赖 | 请求追踪、插件树、代码指引 |
| 好奇的终端用户 | 看 AI "在想什么" | 请求流转可视化、工具调用动画 |

## 功能模块

### 第一版（MVP）

1. **[整体架构图生成](features/architecture-diagrams.md)**
   - 自动扫描 dsh 源码和运行时插件树，生成多视角架构图
   - 支持类图、时序图、数据流图、模块依赖图
   - 图可被模型根据用户提问动态刷新和重组
   - 节点点击展示代码引用和概念说明

2. **[请求流转动态可视化](features/request-flow.md)**
   - 实时追踪一次模型请求经过的所有插件和事件
   - 动画展示数据在插件间的流转和变化
   - 支持回放、暂停、步进、速度控制
   - 点击任意节点查看该时刻的数据快照

### 后续版本

3. **[插件依赖树可视化](features/plugin-dependency-tree.md)**
   - 展示当前 profile 加载的所有 Cordis 插件
   - 服务依赖关系图（谁 inject 了谁）
   - 事件生产/消费关系图
   - 插件启用/禁用影响分析

4. **[概念脑图与代码指引](features/concept-mindmaps.md)**
   - 将 dsh 概念体系组织为交互式脑图
   - 每个概念节点关联源码位置和文档链接
   - 支持"展开子概念"和"查看实现"

5. **[AI 划词问答](features/ai-qa.md)**
   - 在任意图节点、边、说明文本上划词提问
   - 独立 subagent 基于 dsh 源码和文档回答
   - 回答可包含动态生成的补充图表
   - 不干扰主对话

## 系统架构

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser (Client)                         │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌───────────────────┐  │
│  │ Right    │ │ Floating │ │ Bottom   │ │ Trajectory        │  │
│  │ Sidebar  │ │ Window   │ │ Panel    │ │ Teaching View     │  │
│  │ Tab      │ │          │ │          │ │                   │  │
│  └────┬─────┘ └────┬─────┘ └────┬─────┘ └────────┬──────────┘  │
│       │             │             │               │              │
│  ┌────┴─────────────┴─────────────┴───────────────┴──────────┐   │
│  │              Teaching UI Layer (React)                     │   │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────┐ │   │
│  │  │ Diagram  │ │ Request  │ │ Plugin   │ │ Q&A Panel    │ │   │
│  │  │ Renderer │ │ Tracker  │ │ Tree     │ │              │ │   │
│  │  │(Mermaid/ │ │(Cytoscape│ │(React    │ │              │ │   │
│  │  │ Cytoscape│ │ animated)│ │ Flow)    │ │              │ │   │
│  │  │ /ReactF)│ │          │ │          │ │              │ │   │
│  │  └────┬─────┘ └────┬─────┘ └────┬─────┘ └──────┬───────┘ │   │
│  └───────┼─────────────┼─────────────┼──────────────┼─────────┘   │
│          │             │             │              │              │
│  ┌───────┴─────────────┴─────────────┴──────────────┴─────────┐   │
│  │          Teaching Client Plugin (Cordis client half)       │   │
│  │   - Slot registration  - Event subscription                │   │
│  │   - State stores       - RPC client                         │   │
│  └───────────────────────────┬───────────────────────────────┘   │
└──────────────────────────────┼───────────────────────────────────┘
                               │ RPC / SSE
┌──────────────────────────────┼───────────────────────────────────┐
│                        Node.js (Host)                            │
│  ┌───────────────────────────┴───────────────────────────────┐   │
│  │           Teaching Host Plugin (Cordis node half)         │   │
│  │                                                            │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌─────────────────────┐ │   │
│  │  │ Source      │ │ Runtime     │ │ Teaching Subagent   │ │   │
│  │  │ Analyzer    │ │ Inspector   │ │ (AI Q&A + diagram   │ │   │
│  │  │ (AST + docs)│ │ (Cordis ctx)│ │  generation)        │ │   │
│  │  └──────┬──────┘ └──────┬──────┘ └──────────┬──────────┘ │   │
│  │         │               │                   │             │   │
│  │  ┌──────┴───────────────┴───────────────────┴──────────┐ │   │
│  │  │              Diagram Generation Engine               │ │   │
│  │  │   - Graph data model  - Mermaid emitter              │ │   │
│  │  │   - Layout engine     - Model-driven refresh         │ │   │
│  │  └───────────────────────┬──────────────────────────────┘ │   │
│  │                          │                                │   │
│  │  ┌───────────────────────┴──────────────────────────────┐ │   │
│  │  │           Request Flow Tracer                        │ │   │
│  │  │   - Event listener (agent/*, tools/*, llm/*)         │ │   │
│  │  │   - Data snapshot capture  - Timeline builder        │ │   │
│  │  └──────────────────────────────────────────────────────┘ │   │
│  └────────────────────────────────────────────────────────────┘   │
│                                                                    │
│  ┌────────────────────────────────────────────────────────────┐   │
│  │                    dsh Core Services                        │   │
│  │   ctx.llm  ctx.agents  ctx.sessions  ctx.tools  ctx.fs     │   │
│  └────────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────┘
```

## 技术架构

插件采用 dsh 标准的 **dual-face 插件**结构：

- **Host half（Node.js 端）**：源码分析、运行时自省、图数据生成、subagent 管理、事件追踪
- **Client half（浏览器端）**：图表渲染、交互、动画、划词问答 UI

两端通过 dsh 已有的 **RPC + SSE** 通道通信（`@deepseek-ai/dsh-api-remotes`）。

### 数据流

```
用户点击"查看架构图"
  → Client: 发起 RPC teaching.getArchitectureGraph()
  → Host: SourceAnalyzer 扫描源码 + RuntimeInspector 读取插件树
  → Host: DiagramEngine 生成统一图模型 (nodes/edges)
  → Host: 返回图数据 (JSON)
  → Client: 根据图类型选择渲染器 (Mermaid/Cytoscape/ReactFlow)
  → Client: 渲染交互式图表

用户在图上划词提问"什么是 waterfall 事件？"
  → Client: RPC teaching.askQuestion({ term, context })
  → Host: TeachingSubagent 创建一次性 subagent
  → Host: subagent 读取相关源码和文档，生成回答
  → Host: SSE 流式返回回答（可能包含新的图定义）
  → Client: 在浮层中展示回答，内嵌图表

用户发起模型请求时
  → Host: RequestTracer 监听 agent/*, llm/*, tools/* 事件
  → Host: 每个事件捕获数据快照，构建时间线
  → Host: SSE 推送 teaching/trace-event 到 Client
  → Client: Cytoscape 动画展示数据在插件节点间流动
```

## 文档索引

| 文档 | 内容 |
|---|---|
| [architecture.md](architecture.md) | 本文档：整体架构、愿景、原则 |
| [tech-stack.md](tech-stack.md) | 语言、依赖库、技术选型详细分析 |
| [ui-interaction.md](ui-interaction.md) | UI 布局、交互方案、视觉设计规范 |
| [backend.md](backend.md) | 后端架构：源码分析、运行时自省、subagent |
| [frontend.md](frontend.md) | 前端架构：渲染引擎、状态管理、slot 注册 |
| [features/architecture-diagrams.md](features/architecture-diagrams.md) | 功能：整体架构图生成 |
| [features/request-flow.md](features/request-flow.md) | 功能：请求流转动态可视化 |
| [features/plugin-dependency-tree.md](features/plugin-dependency-tree.md) | 功能：插件依赖树可视化（规划） |
| [features/concept-mindmaps.md](features/concept-mindmaps.md) | 功能：概念脑图（规划） |
| [features/ai-qa.md](features/ai-qa.md) | 功能：AI 划词问答（贯穿能力） |

## 与 dsh 的集成点

### 复用的 dsh 能力

| dsh 能力 | 用途 |
|---|---|
| `ctx.llm` | 教学 subagent 的模型调用 |
| `ctx.agents` | 创建/管理教学 subagent |
| `ctx.sessions` | 读取会话事件流（用于请求追踪） |
| `ctx.tools` | 获取工具注册表信息 |
| `ctx.fs` | 读取 dsh 源码文件 |
| `session/event` | 实时监听会话事件 |
| `agent/*` events | 追踪 agent 生命周期 |
| `tools/*` events | 追踪工具执行流水线 |
| `llm/*` events | 追踪模型流式响应 |
| Slot 系统 | 嵌入 UI 到 dsh 前端 |
| ConversationNodeDefinition | 在 trajectory 旁添加教学视角 |

### 新增的 Cordis 服务

| 服务 | ctx key | 职责 |
|---|---|---|
| TeachingService | `ctx.teaching` | 教学插件主服务：图生成、问答、追踪 |

### 新增的会话事件（可选）

教学插件是否需要新增持久会话事件，还是仅使用实时事件？这是一个设计决策点。

- **方案 A**：仅用实时事件（`emit`），教学数据不进入会话日志。轻量但无法回放。
- **方案 B**：新增 `teaching/*` 会话事件，教学注解可持久化和回放。重量但完整。

**建议**：MVP 用方案 A，后续根据需要迁移到方案 B。dsh 的"模型可见即已记录"原则意味着教学数据不进入模型上下文，不需要持久化到会话日志。

## 包结构规划

```
dsh-teaching-plugin/
├── package.json
├── tsconfig.json
├── cordis.yml                    # 插件入口配置
├── src/
│   ├── index.ts                  # Host half 入口
│   ├── host/
│   │   ├── teaching-service.ts   # 主服务
│   │   ├── source-analyzer.ts    # 源码 AST 分析
│   │   ├── runtime-inspector.ts  # Cordis 运行时自省
│   │   ├── diagram-engine.ts     # 图数据模型与生成
│   │   ├── request-tracer.ts     # 请求流追踪
│   │   ├── subagent.ts           # 教学 subagent 管理
│   │   └── mermaid-emitter.ts    # Mermaid 语法生成
│   ├── client/
│   │   ├── index.ts              # Client half apply()
│   │   ├── components/
│   │   │   ├── TeachingPanel.tsx
│   │   │   ├── DiagramView.tsx
│   │   │   ├── RequestFlowView.tsx
│   │   │   ├── FloatingWindow.tsx
│   │   │   └── QaOverlay.tsx
│   │   ├── renderers/
│   │   │   ├── MermaidRenderer.tsx
│   │   │   ├── CytoscapeRenderer.tsx
│   │   │   └── ReactFlowRenderer.tsx
│   │   └── stores/
│   │       ├── diagram-store.ts
│   │       └── trace-store.ts
│   └── shared/
│       ├── graph-types.ts        # 共享图数据类型
│       └── rpc-contract.ts       # RPC 接口定义
├── docs/
│   └── ...
└── README.md
```

## 类比速查

为了让教学更通俗易懂，以下是核心概念的类比（会在 UI 中使用）：

| dsh 概念 | 类比 |
|---|---|
| Cordis Context | 餐厅后厨——每个插件是一个工位，ctx 是传菜窗口 |
| 插件 (Plugin) | 工位上的厨师——有明确的职责，通过传菜口取料/出菜 |
| 服务 (Service) | 菜单上的菜品——任何人都可以通过 ctx.xxx 点这道菜 |
| inject 依赖 | 厨师开工前需要等食材到位 |
| emit 事件 | 按铃叫号——通知所有人某事发生了，但不等回应 |
| waterfall 事件 | 流水线质检——每道工序可以修改产品或拦截，必须调用 next() 传给下一人 |
| Session 日志 | 餐厅的流水账——每一笔订单都记录，不可篡改 |
| Turn | 一桌客人的一次点餐过程 |
| Step | 厨师做的一道菜（一次模型请求+工具调用） |
| Agent Loop | 行政总厨——协调所有厨师，决定下一步做什么 |
| Tool | 厨师手里的厨具——锅、刀、烤箱，执行具体操作 |
| Preset | 套餐配置——不同套餐配备不同的厨师和工具 |
| Seam (能力接缝) | 标准化接口——不管是煤气灶还是电磁炉，只要能加热就能替换 |
