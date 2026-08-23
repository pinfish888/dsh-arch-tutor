# 功能：整体架构图生成

## 目标

自动读取 dsh 源码、运行时插件状态和文档，生成多视角、可交互、可被模型动态刷新的架构图。用户可以从高层 package group 逐步钻取到具体类和函数，每个节点附带代码引用和概念解释。

## 图类型

### 1. 包/模块架构图（Mermaid Flowchart）

展示 dsh 的 package group 和包之间的依赖关系。

**层级**：
- L0: 顶层分组（core / llm / tools / web / fs / shell / ...）
- L1: 每个 group 内的具体包（如 core/session, core/agent-loop）
- L2: 包内关键模块/类

**数据来源**：
- 静态分析：解析各包 `package.json` 的 dependencies + import 语句
- 运行时：`ctx.registry` 获取实际加载的插件
- 文档：`docs/module-graph.md`（dsh 已生成的模块图）

**示例 Mermaid 输出**：
```mermaid
flowchart TB
    subgraph Core["🧠 Core 核心"]
        Session[session<br/>会话日志]
        SysPrompt[system-prompt<br/>提示词组装]
        Tools[tools<br/>工具注册表]
        Agent[agent<br/>Agent 接口]
        AgentLoop[agent-loop<br/>驱动器]
    end
    subgraph Capabilities["⚡ Capabilities 能力"]
        LLM[llm<br/>模型适配]
        FS[fs<br/>文件系统]
        Shell[shell<br/>Shell 执行]
        Terminal[terminal<br/>持久终端]
    end
    subgraph Web["🌐 Web 前端"]
        WebServer[host-webserver]
        Client[client packages]
    end
    AgentLoop --> Session
    AgentLoop --> SysPrompt
    AgentLoop --> LLM
    AgentLoop --> Tools
    Tools --> Shell
    Tools --> FS
    WebServer --> Agent
    Client --> WebServer
```

### 2. 事件时序图（Mermaid Sequence Diagram）

展示一次 turn 中各组件的交互顺序。

**数据来源**：
- `docs/architecture.md` 中的 turn-flow 描述
- 源码中事件 emit/waterfall 调用点
- 运行时实际事件流（请求追踪功能复用）

**图内容**：
- Participant: User, Inbox, AgentLoop, PreStep(waterfall), SystemPrompt, LLM, Tools, ToolExec, Session
- 消息按 turn 生命周期排列
- waterfall 用嵌套框标注
- 循环（多 step）用 loop 框

### 3. 类/接口关系图（Mermaid Class Diagram）

展示核心类型之间的关系。

**数据来源**：
- TypeScript AST 解析：interface/class 声明、extends/implements、方法签名
- 重点关注：`Agent`, `Session`, `ToolDefinition`, `Context`, `Service`, `ConversationNodeDefinition`

**示例**：
```mermaid
classDiagram
    class Context {
        +effect()
        +on()
        +waterfall()
        +inject
    }
    class Service {
        +ctx: Context
    }
    class Agent {
        +id: SessionId
        +status: AgentStatus
        +send()
        +followup()
        +steer()
        +inject()
        +cancel()
    }
    class Session {
        +append()
        +deriveMessages()
        +events()
    }
    class ToolDefinition {
        +schema: ToolSchema
        +execute()
    }
    Service <|-- AgentRegistry
    Context o-- Service : contains
    Agent --> Session : drives
    Agent --> ToolDefinition : uses
```

### 4. 数据流图（Mermaid Flowchart / Cytoscape）

展示数据如何在系统中流动和变换。

**关键数据流**：
- 用户输入 → inbox → pre-step → prompt assembly → LLM request → stream → assistant message → tool calls → results → log
- 会话事件 → deriveMessages() → model history
- 工具注册 → schema → system prompt → model → tool call → execute → result

**用颜色标注数据形态**：
- 蓝色：用户数据
- 绿色：模型数据
- 橙色：工具数据
- 灰色：内部状态

### 5. 能力 Seam 图（Cytoscape 力导向图）

展示 Service Definition / Provider / Consumer 三者关系。

**数据来源**：
- 源码中 Service 定义和注册
- `inject` 声明推导消费关系
- `docs/capability-seams.md`

**节点类型**：
- 菱形：Seam（能力接口，如 `ctx.llm`, `ctx.fs`, `ctx.shell`）
- 矩形：Provider（实现，如 deepseek adapter, local fs, local shell）
- 圆形：Consumer（使用方，如 agent-loop, tool-fs, tool-bash）

**边**：
- 实线：provides / consumes
- 虚线：可替换关系

### 6. 状态机图（Mermaid State Diagram）

展示 Agent 生命周期和 Turn/Step 状态转换。

**数据来源**：
- `AgentStatus = 'idle' | 'running'`
- Turn/Step 的 open/closed 状态
- 错误和取消的转换

## 图生成引擎

### 统一图数据模型

所有图先转为中间表示，再渲染为具体格式：

```typescript
interface GraphModel {
  nodes: GraphNode[]
  edges: GraphEdge[]
  metadata: {
    title: string
    description: string
    type: DiagramType
    source: 'static' | 'runtime' | 'model' | 'hybrid'
  }
}

interface GraphNode {
  id: string
  label: string
  kind: 'package' | 'class' | 'service' | 'event' | 'plugin' | 'data' | 'user' | 'model' | 'tool'
  group?: string
  description?: string
  codeRefs?: CodeReference[]
  docRefs?: string[]
  analogy?: string
  properties?: Record<string, string>
}

interface GraphEdge {
  source: string
  target: string
  label?: string
  kind: 'imports' | 'calls' | 'emits' | 'listens' | 'provides' | 'consumes' | 'extends' | 'data-flow' | 'depends-on'
  direction?: 'forward' | 'backward' | 'both'
}

interface CodeReference {
  package: string
  path: string
  lineStart: number
  lineEnd?: number
  symbol?: string
}
```

### 生成管道

```
SourceAnalyzer              RuntimeInspector
     │                            │
     │ parse AST                  │ read ctx.registry
     │ extract imports            │ list services
     │ read docs                  │ enumerate plugins
     ▼                            ▼
┌─────────────────────────────────────┐
│         GraphAssembler              │
│  (merge static + runtime + docs)    │
└─────────────────┬───────────────────┘
                  │
                  ▼
         ┌─────────────────┐
         │   GraphModel    │  (统一中间表示)
         └───┬─────────┬───┘
             │         │
     ┌───────▼───┐ ┌───▼──────────┐
     │ Mermaid   │ │ Cytoscape    │
     │ Emitter   │ │ JSON Emitter │
     └───────┬───┘ └───┬──────────┘
             │         │
             ▼         ▼
         Mermaid    Cytoscape.js
         text        instance
```

### 模型刷新机制

当用户提问或要求"换个角度展示"时，subagent 可以生成新的图：

1. Host 将当前 GraphModel + 用户问题发给教学 subagent
2. Subagent 可以：
   - 调用 `read_source` 工具读取更多代码细节
   - 调用 `generate_diagram` 工具，输出 Mermaid 文本或 GraphModel JSON
   - 调整图的聚焦点、过滤节点、添加说明
3. Host 验证模型生成的图（节点 ID 是否有效、Mermaid 语法是否正确）
4. 推送到 Client 渲染
5. 用户可以"恢复原始图"或"基于此图继续提问"

**安全约束**：
- 模型只能修改图的展示层（布局、过滤、分组、注释），不能伪造不存在的代码关系
- 模型生成的节点必须有源码依据，Host 验证 codeRefs 指向真实文件
- 模型可以添加"解释性"节点（如类比说明），但用不同样式区分

## 钻取交互

### 面包屑导航

```
架构 > Core > agent-loop > Agent 类 > send() 方法
```

每一级对应图的缩放层级：
1. **L0 架构总览**：package group 级，~15 个节点
2. **L1 包详情**：选中 group 内的包和关键类，~20-40 节点
3. **L2 类/接口**：选中包的类型图，~10-20 节点
4. **L3 代码**：展示关键代码片段（只读，带语法高亮）

### 节点详情卡片

点击节点后，在图下方或侧栏展示：

```
┌─────────────────────────────────────────┐
│ 🧩 agent-loop                           │
│                          [📄 源码] [❓]  │
├─────────────────────────────────────────┤
│ 类型: package                           │
│ 职责: 实现 Agent 接口的默认驱动器        │
│                                         │
│ 💡 类比:                                 │
│ agent-loop 就像餐厅的行政总厨——它不亲手  │
│ 做菜，而是协调各个工位：接单、分配给厨师、│
│ 检查出品、决定下一步做什么。              │
│                                         │
│ 关键导出:                                │
│ • AgentLoop service (ctx.agentLoop)     │
│ • create() / resume()                   │
│                                         │
│ 代码引用:                                │
│ • packages/core/agent-loop/src/index.ts │
│   - class AgentLoopService              │
│   - create() L42-L89                    │
│                                         │
│ 监听事件:                                │
│ • (通过 agent-loop 内部逻辑)             │
│                                         │
│ [🔍 查看内部架构] [📊 生成时序图]        │
└─────────────────────────────────────────┘
```

## 图视角切换

工具栏提供视角切换下拉：

| 视角 | 图类型 | 聚焦 |
|---|---|---|
| 架构总览 | Flowchart | 所有 package group |
| 核心流转 | Flowchart (动画) | turn/step 数据流 |
| 事件时序 | Sequence | 一次 turn 的事件顺序 |
| 类关系 | Class | 核心接口和类 |
| 能力 Seam | 力导向 | Service/Provider/Consumer |
| 插件组合 | Tree/Flow | 当前 profile 的插件树 |
| 状态机 | State | Agent/Turn 生命周期 |

## 代码引用集成

节点关联的代码引用支持两种操作：

1. **在 dsh 中打开**：如果 dsh 有文件打开能力（LSP/编辑器），跳转到对应位置
2. **浮窗预览**：在教学浮窗中展示代码片段（只读，语法高亮，20行窗口）

代码引用从 AST 分析中自动提取：
- 包的入口点 → `package.json` 的 `main`/`exports`
- Service 类 → `class XxxService` 声明位置
- 事件声明 → `interface XxxEventMap` 中的条目
- 关键函数 → 导出的 function 声明

## 缓存与更新

- 静态分析结果在插件启动时构建一次，缓存于内存
- 文件监听（可选）：源码变化时增量更新
- 运行时数据每次请求重新获取（插件可能被 HMR 重载）
- 用户手动点击"刷新"按钮强制重新分析

## MVP 范围

第一版实现：
1. ✅ 包架构图（L0 + L1，Mermaid flowchart）
2. ✅ Turn 时序图（从文档和事件流生成，Mermaid sequence）
3. ✅ 节点点击展示详情（描述 + 代码路径 + 类比）
4. ✅ 图视角切换
5. ✅ 模型刷新图（subagent 生成 Mermaid）
6. ⏳ 类图（L2 钻取）
7. ⏳ 能力 Seam 力导向图
8. ⏳ 代码片段浮窗预览
