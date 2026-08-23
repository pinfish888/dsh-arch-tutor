# UI / 交互设计

## 设计原则

1. **不打断主流程**：教学辅助是"第二屏幕"体验，不遮挡对话、不干扰模型交互
2. **渐进式展开**：从概览到细节，点击钻取，而非一次性展示所有信息
3. **视觉层次清晰**：用颜色、大小、动画权重区分"正在发生"、"已完成"、"未开始"
4. **dsh 原生感**：复用 dsh 的设计 token（`--dsw-*`）、CSS Modules、暗色主题，视觉上融为一体
5. **可关闭可最小化**：任何教学面板都可以收起，不占用工作空间

## UI 嵌入位置

教学插件同时注册四个 UI 位置，用户按需打开：

```
┌──────────────────────────────────────────────────────────────────┐
│ ┌──────┐ ┌───────────────────────────────────────┐ ┌──────────┐ │
│ │      │ │                                       │ │ Details  │ │
│ │ Side │ │         Conversation                  │ │ Panel    │ │
│ │ bar  │ │                                       │ │          │ │
│ │      │ │  ┌─────────────────────────────────┐  │ │ [Tool]   │ │
│ │  📚   │ │  │  Trajectory / Chat  | Teaching │  │ │ [Teach]◄├─┤
│ │      │ │  │                        View    │  │ │ [Trace]  │ │
│ │      │ │  └─────────────────────────────────┘  │ │          │ │
│ │      │ │                                       │ │          │ │
│ │      │ │  ┌──────────────────────┐             │ │          │ │
│ │      │ │  │  Input Composer      │             │ │          │ │
│ │      │ │  └──────────────────────┘             │ │          │ │
│ └──────┘ └───────────────────────────────────────┘ └──────────┘ │
│                                                                    │
│    ┌─────────────────────────────────────┐                        │
│    │ 📊 Teaching Panel (Bottom / Float)  │ ◄─ 可拖拽浮窗/底部面板 │
│    └─────────────────────────────────────┘                        │
└──────────────────────────────────────────────────────────────────┘
```

### 1. 右侧边栏标签页（Details Panel Tab）

**Slot**: 注册到 details panel 的子 slot（需要 ui-conversation 声明 details 子 slot；如果没有，用 `shell.overlay` 模拟右侧面板）

**用途**：架构图浏览、概念讲解、插件详情

**内容**：
- Tab 1: "架构" — Mermaid 渲染的架构图，可切换不同视角
- Tab 2: "插件" — 当前会话的插件树（React Flow）
- Tab 3: "概念" — 概念脑图（React Flow，后续版本）
- 每个图的节点点击后，下方展示详情卡片

**交互**：
- 图支持缩放、拖拽、全屏
- 节点 hover 显示 tooltip（一句话说明）
- 节点点击展开详情卡片（代码引用、文档链接、"问 AI"按钮）
- 图类型切换下拉菜单（架构图 / 时序图 / 数据流图 / 类图）

### 2. Trajectory 旁的教学视角

**Slot**: `conversation.view` slot（Trajectory 已注册为一个视图标签页）

**用途**：在看 trajectory 时间线时，同步看到可视化的请求流转图

**实现**：
- 注册一个新的 ConversationNodeDefinition 或视图标签
- 左侧是 Trajectory 时间线，右侧（或切换视图）是 Cytoscape 动态流转图
- 点击 trajectory 某一行 → 流转图高亮对应节点/边
- 流转图节点点击 → trajectory 滚动到对应事件

**两种视图模式**：
- **并排模式**：左 trajectory + 右图（宽屏时）
- **切换模式**：标签页切换（窄屏时）

### 3. 可拖拽浮窗（Floating Window）

**Slot**: `shell.overlay`（list 类型，天然支持多入口叠加）

**用途**：划词问答的回答展示、独立的请求追踪窗口

**特性**：
- 可拖拽到屏幕任意位置
- 可调整大小
- 可最小化为右下角浮动按钮
- 可全屏
- 多个问答浮窗可同时存在（每个问题一个窗口）
- z-index 层级管理，点击置顶

**触发方式**：
- 划词后弹出的小工具栏 → 点击"解释"→ 打开浮窗
- 工具栏中的"追踪请求"按钮 → 打开追踪浮窗

### 4. 底部面板（DevTools 风格）

**Slot**: `shell.overlay` 或自定义底部面板（如果 layout 支持）

**用途**：实时请求追踪、事件日志、性能数据

**DevTools 风格设计**：
- 类似 Chrome DevTools 的底部可展开面板
- 顶部标签：Flow / Events / Plugins / Console
- 可调整高度，可完全收起
- 默认收起，有请求进行时显示脉冲提示

**面板内容**：
- **Flow 标签**：Cytoscape 大图画布，展示实时请求流转
- **Events 标签**：事件流表格（类似 trajectory 但更技术向，显示事件名、payload 摘要、时间戳）
- **Plugins 标签**：本次请求涉及的插件列表及其耗时
- **Console 标签**：教学 subagent 的对话记录

## 核心交互流程

### 流程一：查看架构图

```
用户点击工具栏 📚 图标
  → 右侧边栏打开，默认展示"架构"tab
  → Mermaid 图渲染：dsh 整体架构（package group 级别）
  → 图中节点为 package group（core/llm/tools/web/...）
  → 节点颜色按功能分类（核心=蓝，能力=绿，UI=紫，基础设施=灰）

用户点击 "core" 节点
  → 下方滑出详情卡片：
    - 包列表和职责
    - "深入查看" 按钮
    - "问 AI" 按钮
  → 用户点击 "深入查看"
    → 图刷新为 core 包内部架构（session/system-prompt/tools/agent/agent-loop）
    → 面包屑导航显示 "架构 > Core"
  → 用户点击 "agent-loop" 节点
    → 详情卡片展示该包的关键类和函数
    → 代码引用链接（点击跳转到源码，或在浮窗中展示代码片段）
```

### 流程二：实时追踪请求

```
用户发送一条消息
  → 底部面板的 Flow 标签自动高亮（脉冲提示）
  → 用户展开面板
  → Cytoscape 画布显示初始节点：User → Inbox → AgentLoop
  → 事件实时驱动动画：

  turn/start → Inbox 节点高亮，边流动到 AgentLoop
  agent/pre-step → PreStep 节点出现，显示监听器列表
  step/start → Step 节点高亮
  agent/request → 边从 AgentLoop 流向 LLM，流动粒子表示请求数据
  llm/stream → LLM 节点脉冲，边回流显示 token 流动
  assistant/message → Assistant 节点出现
  tool/call → 边流向 Tool 节点，工具名标注在边上
  tools/pre-execute → 工具前处理链展开
  tools/execute → Tool 节点高亮执行
  tool/result → 边回流结果
  step/end → Step 节点变绿
  ... 循环 ...
  turn/end → 所有节点变绿，动画结束

用户可以：
  - 暂停/继续动画
  - 拖动进度条回放
  - 点击任意节点查看当时的数据快照
  - 悬停边查看传输的数据摘要
  - 调速（0.5x / 1x / 2x / 跳过动画直接看结果）
```

### 流程三：划词提问

```
用户在架构图节点文本上选中 "waterfall"
  → 选中文字旁浮现小工具栏：[💡 解释] [🔍 搜代码] [❓ 提问]
  → 用户点击 "💡 解释"
  → 右下角弹出浮窗：
    ┌─────────────────────────────┐
    │ 💡 waterfall 事件    [_][□][×]│
    ├─────────────────────────────┤
    │ 类比：流水线质检             │
    │                             │
    │ waterfall 就像工厂流水线...  │
    │                             │
    │ [📊 生成时序图] [📄 看源码]  │
    └─────────────────────────────┘
  → 回答流式出现
  → 用户点击 "生成时序图"
    → 浮窗扩展，内嵌一张 Mermaid 时序图展示 waterfall 执行流程
```

## 视觉设计

### 颜色系统

复用 dsh 的 `--dsw-*` CSS token，教学图表使用语义色：

| 语义 | 颜色 | 用途 |
|---|---|---|
| 核心路径 | `--dsw-color-accent`（品牌蓝） | agent loop、核心数据流 |
| 模型/AI | `--dsw-color-success`（绿） | LLM 调用、AI 生成 |
| 工具 | `--dsw-color-warning`（橙） | 工具执行节点 |
| 用户 | `--dsw-color-info`（青） | 用户输入 |
| 错误 | `--dsw-color-danger`（红） | 失败、重试 |
| 被动/未激活 | `--dsw-color-text-tertiary`（灰） | 未执行的插件 |

### 动画规范

| 动画 | 时长 | 缓动 | 用途 |
|---|---|---|---|
| 节点脉冲 | 1s 循环 | ease-in-out | 当前正在处理的节点 |
| 边流动 | 1.5s 循环 | linear | 数据传输中 |
| 节点出现 | 300ms | ease-out | 新节点进入 |
| 面板滑入 | 250ms | ease-out | 侧栏/详情展开 |
| 浮窗弹出 | 200ms | spring | 问答浮窗 |
| 颜色渐变 | 500ms | ease | 状态变化（进行→完成） |

### 图标

使用 dsh 已有的图标体系（如果有），否则用 Lucide Icons（轻量、tree-shakeable）：
- 📚 架构/学习
- 🔄 请求追踪
- 🧩 插件
- 💡 解释/提示
- ❓ 提问
- 📊 图表
- ⏯ 播放/暂停
- ⏮ ⏭ 步进

### 排版

- 标题：`--dsw-font-title`
- 正文：`--dsw-font-body`
- 代码：`--dsw-font-mono`
- 节点标签：12px，font-weight 500
- 说明文字：14px，行高 1.6

## 响应式设计

| 断点 | 布局 |
|---|---|
| >1200px | 右侧边栏 + 对话 + 底部面板可同时展开 |
| 800-1200px | 右侧边栏覆盖式（不挤压对话），底部面板半屏 |
| <800px | 所有面板全屏覆盖，浮窗全屏 |

## 可访问性

- 所有图表提供文本替代（树状结构的 ARIA label）
- 键盘导航：Tab 在节点间切换，Enter 展开详情，Esc 关闭浮窗
- 动画遵循 `prefers-reduced-motion`，降低动画频率
- 颜色不是唯一信息载体，配合图标和文字
- 划词工具栏支持键盘触发

## dsh Slot 注册映射

| UI 位置 | Slot | scope | kind |
|---|---|---|---|
| 右侧教学标签页 | `details.teaching`（需在 details 声明子 slot）或 `shell.overlay` | session | single |
| Trajectory 教学视角 | `conversation.view` | session | single |
| 浮窗 | `shell.overlay` | root | list |
| 底部面板 | `shell.overlay`（固定底部定位） | root | single |

> **注意**：需要确认 details panel 是否暴露了子 slot 用于添加标签页。如果没有，教学插件可以：
> 1. 向 ui-conversation 提议添加 `details.tabs` slot
> 2. 或者在 `shell.overlay` 中自建右侧面板（通过 ctx.layout 控制面板开合）
>
> MVP 建议先用 `shell.overlay` 实现，后续再 slot 化。
