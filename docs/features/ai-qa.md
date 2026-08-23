# 功能：AI 划词问答（贯穿能力）

## 目标

用户可以在任意图节点、边、说明文本、代码片段上划词，直接向 AI 提问并获得基于 dsh 源码的准确回答。AI 回答可以包含动态生成的图表。这不是一个独立模块，而是贯穿所有教学视图的基础能力。

## 交互入口

### 1. 划词工具栏

在教学面板内选中任意文本后，浮现工具栏：
- 💡 **解释**：直接解释选中词
- 📊 **画图**：让 AI 生成相关图表
- ❓ **提问**：打开输入框，用户输入完整问题
- 📋 **复制**

### 2. 节点问号按钮

每个图节点详情卡片上有 ❓ 按钮，点击后：
- 快捷问题选项（"这个是做什么的？"、"它如何工作？"、"给我看代码"、"画时序图"）
- 自定义问题输入

### 3. 全局提问

工具栏有统一的提问入口，可以问任何 dsh 相关问题。

## 回答展示

### 浮窗（Floating Window）

每个回答打开一个独立浮窗：
- 可拖拽、可调整大小、可最小化
- 多个问答浮窗可同时存在
- 浮窗内展示：问题、流式回答、来源引用、相关图表
- 支持 Markdown 渲染、代码高亮、Mermaid 图表

### 回答内容结构

```
┌─────────────────────────────────────┐
│ ❓ "什么是 waterfall 事件？"  [_][□][×]│
├─────────────────────────────────────┤
│ 💡 一句话：waterfall 是一种事件分     │
│ 发模式，监听器按顺序执行，可以修改     │
│ 数据或短路，必须调用 next() 传递。    │
│                                     │
│ 🍳 类比：                            │
│ 想象工厂流水线质检...                 │
│                                     │
│ 📊 图解：                            │
│ [Mermaid 时序图展示 waterfall 流程]  │
│                                     │
│ 📝 详解：                            │
│ waterfall 监听器签名是...            │
│                                     │
│ 💻 代码示例：                         │
│ ```typescript                       │
│ ctx.on('agent/request', async       │
│   (payload, next) => {              │
│   const config = await next()       │
│   return { ...config, model: 'r1' } │
│ })                                  │
│ ```                                 │
│                                     │
│ 📚 来源：                            │
│ • docs/cordis-primer.zh.md#L32-L38 │
│ • packages/core/agent/src/...       │
│                                     │
│ [👍 有帮助] [👎 不准确] [继续追问]   │
└─────────────────────────────────────┘
```

### 继续追问

回答底部有"继续追问"输入框，保持上下文连贯。追问历史在同一个浮窗内折叠展示。

## 技术实现

### Subagent 管理

详见 [backend.md](../backend.md#教学-subagent)。关键点：

- 教学 subagent 复用 dsh 的 `ctx.agents.create()`
- 独立 SessionId，不干扰主会话
- 按需创建，超时销毁
- 工具集：read_source, search_code, list_packages, get_event_info 等

### 上下文构建

提问时传递给 subagent 的上下文：

```typescript
interface QuestionContext {
  // 选中的文本
  selectedText: string
  // 所在图节点信息（如适用）
  node?: {
    id: string
    type: string
    label: string
    data: unknown
  }
  // 所在边信息（如适用）
  edge?: {
    source: string
    target: string
    label?: string
  }
  // 当前图的完整模型（帮助 AI 理解上下文）
  currentGraph?: GraphModel
  // 当前查看的代码引用
  codeRef?: CodeReference
  // 之前的对话历史（同一会话内）
  history?: QAHistoryItem[]
}
```

### 流式输出

通过 SSE 从 Host 推送 `AnswerChunk`（定义见 backend.md）：
- `text-delta`：Markdown 文本
- `diagram-content`：Mermaid 图表代码
- `sources`：代码/文档引用
- `done` / `error`

Client 实时拼接 Markdown，遇到 Mermaid 代码块时切换到图表渲染器。

### 反馈循环

用户标记"不准确"时：
1. 将反馈发送到 Host
2. 记录用于改进（可选：发送到遥测）
3. 提供"让 AI 重新回答"按钮

## 约束

- 回答必须有来源依据，不编造 API
- 模型生成的图表经过语法验证
- 教学 subagent 的 token 消耗独立计算，不占用主会话
- 回答默认中文（跟随 dsh 的语言设置）
