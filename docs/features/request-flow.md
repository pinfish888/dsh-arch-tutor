# 功能：请求流转动态可视化

## 目标

当用户在前端真实请求模型时，把一次完整请求所经过的插件、事件分发、数据流转变化过程以动画方式实时展现。支持暂停、回放、步进和钻取数据快照，让用户"看见"AI 的思考过程。

## 核心概念

### 类比：请求追踪就像"快递物流"

一次模型请求就像一个快递包裹的旅程：
- **User** 是寄件人
- **Inbox** 是快递驿站（暂存待处理）
- **AgentLoop** 是分拣中心（决定怎么处理）
- **PreStep 监听器** 是安检通道（waterfall，可以拦截或修改）
- **SystemPrompt** 是打包员（把所有东西组装成包裹）
- **LLM** 是远方的仓库（处理后返回结果）
- **Tools** 是配送站（执行具体操作）
- **Session Log** 是物流记录单（每一步都签收记录）

图上的每个节点是一个"站点"，边是"运输路线"，动画粒子是"包裹"（数据）。

## 追踪的事件范围

### Host 端监听的事件

请求追踪插件在 Host 端注册以下事件监听器：

| 事件 | 模式 | 追踪内容 |
|---|---|---|
| `turn/start` | session event | 轮次开始 |
| `agent/inbox/inserted` | emit | 消息进入 inbox |
| `agent/inbox/claimed` | emit | 消息被认领 |
| `agent/pre-step` | waterfall | 步骤前决策（reject/enter） |
| `step/start` | session event | 步骤开始 |
| `agent/request` | waterfall | 模型请求配置（可被替换） |
| `llm/stream` | waterfall | 流式响应（chunk 到达） |
| `assistant/chunk` | session event | 助手输出分片 |
| `assistant/message` | session event | 助手完整消息 |
| `tool/call` | session event | 工具调用 |
| `tools/pre-execute` | waterfall | 工具执行前 |
| `tools/execute` | waterfall | 工具执行中 |
| `tools/post-execute` | waterfall | 工具执行后 |
| `tool/result` | session event | 工具结果 |
| `llm/retry` | emit | 模型重试 |
| `agent/error` | emit | 错误 |
| `step/end` | session event | 步骤结束 |
| `agent/turn-stopping` | serial | 轮次即将结束 |
| `turn/end` | session event | 轮次结束 |

### 事件数据采集

每个事件捕获以下信息：

```typescript
interface TraceEvent {
  seq: number              // 事件序号（来自 session log）
  type: string             // 事件类型
  timestamp: number        // 时间戳
  turn?: number            // 所属轮次
  step?: number            // 所属步骤
  pluginId?: string        // 触发/处理该事件的插件（如可知）
  dataSnapshot: unknown    // 事件数据的摘要（非完整 payload，避免过大）
  dataDiff?: DataChange[]  // 与上一状态的数据变化
}

interface DataChange {
  path: string             // 数据变化路径，如 "messages[2].content"
  before: unknown          // 变化前值摘要
  after: unknown           // 变化后值摘要
  changeType: 'added' | 'removed' | 'modified'
}
```

**数据快照策略**：
- 不保存完整 payload（可能包含大段文本或 base64 图片）
- 保存结构摘要：消息数量、token 数、工具名、关键标志位
- 文本内容截断到前 100 字符 + 长度标注
- 用户可以点击"查看完整数据"按需加载

## 图模型

### 节点布局

使用 Cytoscape.js 的 dagre（层次）布局，从上到下展示请求流转：

```
                    ┌──────────┐
                    │   User   │
                    └────┬─────┘
                         │ followup/steer/inject
                    ┌────▼─────┐
                    │  Inbox   │ (next-turn / next-step 队列)
                    └────┬─────┘
                         │ claim
              ┌──────────▼──────────┐
          ┌───┤   agent/pre-step    ├───┐
          │   │  (waterfall chain)  │   │
        reject                    enter
          │                          │
          ▼                          ▼
    [turn closes]            ┌──────────────┐
                             │  step/start   │
                             └──────┬───────┘
                                    │
                    ┌───────────────▼───────────────┐
                    │   System Prompt Assembly       │
                    │   (prompt sections + schemas)  │
                    └───────────────┬───────────────┘
                                    │
                    ┌───────────────▼───────────────┐
                    │      agent/request             │
                    │      (waterfall chain)         │
                    │  [plugin A] → [plugin B] → ... │
                    └───────────────┬───────────────┘
                                    │ LlmCallConfig
                             ┌──────▼──────┐
                             │     LLM     │
                             │  (provider) │
                             └──────┬──────┘
                                    │ stream chunks
                    ┌───────────────▼───────────────┐
                    │     assistant/chunk*          │
                    │     assistant/message         │
                    └───────────────┬───────────────┘
                                    │
                          ┌─────────┴─────────┐
                          │  tool/call?       │
                          │  (0 or more)      │
                          └─────────┬─────────┘
                          yes       │      no
                    ┌──────────────▼──┐    │
                    │ tools/pre-exec  │    │
                    │ tools/execute   │    │
                    │ tools/post-exec │    │
                    │ tool/result     │    │
                    └──────────────┬──┘    │
                           │       │       │
                           ▼       ▼       ▼
                        [loop back: another step]
                                    │
                           (no more work)
                                    │
                    ┌───────────────▼───────────────┐
                    │      agent/turn-stopping       │
                    └───────────────┬───────────────┘
                                    │
                             ┌──────▼──────┐
                             │  turn/end   │
                             └─────────────┘
```

### 节点状态

每个图节点有以下状态，通过颜色和动画表示：

| 状态 | 视觉 | 含义 |
|---|---|---|
| `idle` | 灰色 | 尚未到达 |
| `active` | 品牌蓝 + 脉冲动画 | 正在处理 |
| `streaming` | 绿色 + 粒子从节点流出 | 正在接收/发送流数据 |
| `waiting` | 黄色 + 缓慢呼吸 | 等待异步操作（如工具执行） |
| `completed` | 绿色（静态） | 已完成 |
| `skipped` | 灰色虚线 | 被跳过（如 pre-step reject） |
| `error` | 红色 + 震动 | 出错 |
| `retrying` | 橙色 + 循环箭头 | 正在重试 |

### 边与数据流动画

- **静态边**：节点之间的固定连接（灰色细线）
- **活跃边**：当前有数据通过（品牌色加粗）
- **流动粒子**：沿边移动的光点，表示数据正在传输
  - 粒子大小 ≈ 数据大小（token 数）
  - 粒子颜色 ≈ 数据类型（蓝=请求，绿=响应，橙=工具）
- **waterfall 链**：展开为垂直的子节点链，显示每个监听器
  - 调用 `next()` 的监听器：绿色边框
  - 短路（未调用 next）：红色边框 + 闪电图标
  - 修改了数据的监听器：黄色边框 + 铅笔图标

### waterfall 展开

waterfall 事件（pre-step、request、tools/*）是教学重点。图上用特殊的"展开"视图：

```
┌─────────────────────────────────────┐
│        agent/request (waterfall)    │
├─────────────────────────────────────┤
│  ┌───────────────────────────────┐  │
│  │ 1. guard-plugin              │  │
│  │    [观测] → next()           │  │
│  └───────────────────────────────┘  │
│  ┌───────────────────────────────┐  │
│  │ 2. model-selection-plugin   ⚡ │  │
│  │    [替换配置] → next()       │  │  ← 黄色：修改了数据
│  └───────────────────────────────┘  │
│  ┌───────────────────────────────┐  │
│  │ 3. telemetry-plugin         │  │
│  │    [观测] → next()           │  │
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

每个 waterfall 监听器卡片显示：
- 插件名/监听器标识
- 操作类型（观测 / 修改 / 短路）
- 耗时
- 数据变化摘要（点击展开详情）

## 实时追踪 vs 回放

### 实时模式

当用户发送消息时：
1. Host 端 RequestTracer 开始监听事件
2. 每个事件通过 SSE 推送到 Client
3. Client 的 trace store 累积事件
4. Cytoscape 实例根据事件更新节点状态和动画
5. 新节点带"入场动画"（从上方滑入 + 淡入）
6. 图自动滚动到最新活跃节点

**实时控制**：
- 暂停：冻结动画，但事件继续在后台累积
- 继续：从暂停位置继续播放
- 实时跟随：新事件自动滚动到底部（可关闭以检查历史）

### 回放模式

请求完成后，所有 trace 数据保留在内存中。用户可以：
- 拖动时间轴 scrubber 跳转到任意时刻
- 播放/暂停
- 步进（逐事件前进/后退）
- 调速：0.25x / 0.5x / 1x / 2x / 4x
- 点击任意事件直接跳转

时间轴 UI：
```
◀◀  ◀  ▶/⏸  ▶▶   0.5x   │  00:03.2  /  00:12.8  │ ●━━━━━━━━○━━━━│
                                          ↑
                                     当前位置
```

## 数据检查

### 节点点击

点击任意节点弹出数据面板（右侧或浮窗）：

```
┌─────────────────────────────────────┐
│ 📦 LLM Request                      │
├─────────────────────────────────────┤
│ 时间: 14:32:01.234                  │
│ 状态: ✅ completed                  │
│ 耗时: 2.3s                          │
│ Provider: deepseek                  │
│ Model: deepseek-chat                │
│                                     │
│ 请求数据:                            │
│ ├─ messages: 8 条                   │
│ ├─ tools: 12 个 schema              │
│ ├─ max_tokens: 4096                 │
│ └─ temperature: 0.0                 │
│                                     │
│ 响应数据:                            │
│ ├─ finish_reason: tool_calls        │
│ ├─ input_tokens: 1,234              │
│ ├─ output_tokens: 89                │
│ ├─ cache_read: 800                  │
│ └─ tool_calls: 1 (bash)            │
│                                     │
│ 数据变化:                            │
│ ├─ [+] messages[8] assistant        │
│ └─ [~] token_usage: 0 → 1323        │
│                                     │
│ [📋 复制完整 JSON]  [❓ 问 AI]       │
└─────────────────────────────────────┘
```

### 边检查

悬停/点击边显示传输的数据摘要：

```
──→ agent/request → LLM ──→
   传输: LlmCallConfig
   {
     provider: "deepseek",
     model: "deepseek-chat",
     messages: [...8]
   }
```

### Diff 视图

当 waterfall 监听器修改了数据时，展示 diff：

```diff
  agent/request 配置变更 (by model-selection plugin)
- model: "deepseek-chat"
+ model: "deepseek-reasoner"
+ reasoning_effort: "high"
```

## 多轮/多步导航

当一次 turn 包含多个 step 时：
- Step 导航栏显示 `Step 1 → Step 2 → Step 3`
- 当前 step 高亮
- 每个 step 显示摘要（模型响应类型、工具调用数、耗时）
- 点击切换到该 step 的图视图
- 整个 turn 的图可以折叠为一个大节点（概览模式）

## 与 Trajectory 视图的联动

教学流转图与 dsh 已有的 Trajectory 视图双向联动：

| 操作 | 效果 |
|---|---|
| 点击流转图节点 | Trajectory 滚动到对应事件行并高亮 |
| 点击 Trajectory 行 | 流转图跳转/高亮对应节点 |
| 悬停流转图节点 | Trajectory 对应行高亮 |
| Trajectory 选择区间 | 流转图只显示该区间的路径 |

实现方式：
- 两者共享 session 事件数据（通过 dsh 的 runtime session store）
- 通过 dsh 的 location data 机制或简单的事件总线通信
- 选中状态提升到共享 store

## 技术实现要点

### Host 端 RequestTracer

```typescript
// 伪代码结构
class RequestTracer {
  private traces = new Map<SessionId, TraceBuilder>()

  apply(ctx: Context) {
    // 监听所有相关事件
    ctx.on('session/event', (event, session) => {
      if (!this.isTracked(session.id)) return
      this.recordEvent(session.id, event)
    })

    // waterfall 事件需要特殊处理以捕获 before/after
    ctx.on('agent/request', async (payload, next) => {
      const traceId = this.startEvent(payload.agent.id, 'agent/request', payload)
      const config = await next()
      this.endEvent(traceId, { modified: config !== payload })
      return config
    })
    // ... 其他 waterfall 事件类似
  }
}
```

**关键挑战**：
1. Waterfall 事件的 before/after 捕获：需要包装监听器
2. 识别哪个插件处理了事件：Cordis 的事件监听器默认不暴露插件身份，需要通过 `ctx` 层级追踪
3. 性能：高频 `assistant/chunk` 事件不能每个都推送，需要批量/节流
4. 大 payload：只推摘要，完整数据按需 RPC 拉取

### 事件节流策略

| 事件类型 | 推送策略 |
|---|---|
| turn/start, step/start, step/end, turn/end | 立即推送 |
| assistant/chunk (text-delta) | 批量：每 100ms 或 50 个 chunk 合并一次 |
| assistant/chunk (usage) | 不推送实时，最终 usage 在 message 时推送 |
| tool/call, tool/result | 立即推送 |
| llm/retry, agent/error | 立即推送 |
| waterfall 生命周期 | 立即推送（start/end） |

### Client 端动画引擎

Cytoscape 动画使用：
- `cy.animate()` 处理节点状态过渡
- CSS 动画处理脉冲和流动粒子（通过 Cytoscape 的 `style` 函数设置 class）
- `edge.control-point-distances` 实现曲线
- 自定义边样式实现流动粒子效果（使用 `line-style` 和 `line-gradient` 或动画 background）

**性能优化**：
- 离线节点（未到达）先添加但设为 `opacity: 0`，避免运行时频繁 add/remove
- 流式 chunk 不触发 Cytoscape 重新布局，只更新已有节点的标签/数值
- 使用 `cy.batch()` 批量样式更新
- 不可见区域的节点降低动画帧率

### SSE 事件协议

Host 到 Client 的追踪事件通过 dsh 的 SSE 通道（或独立的 SSE endpoint）：

```typescript
// 推送到客户端的消息类型
type TraceClientMessage =
  | { type: 'trace-start'; sessionId: string; turn: number; timestamp: number }
  | { type: 'trace-event'; event: TraceEvent }
  | { type: 'trace-node-update'; nodeId: string; status: NodeStatus; data?: unknown }
  | { type: 'trace-edge-activate'; source: string; target: string; meta?: EdgeMeta }
  | { type: 'trace-batch'; events: TraceEvent[] }  // 批量事件
  | { type: 'trace-end'; sessionId: string; turn: number; summary: TurnSummary }
```

## 教学增强

### 事件说明卡

第一次出现某类事件时（或用户点击问号），展示教学卡片：

```
┌─────────────────────────────────────┐
│ 💡 agent/pre-step 是什么？          │
├─────────────────────────────────────┤
│ 类比：安检通道                       │
│                                     │
│ 在每个步骤开始前，agent/pre-step     │
│ 是一个 waterfall（瀑布式）事件。     │
│ 注册的监听器按顺序执行，可以：        │
│ ✅ 放行（调用 next）                │
│ ✏️  修改消息（返回 enter 带新消息）  │
│ 🚫 拦截（返回 reject，步骤不开始）  │
│                                     │
│ 这是 dsh 权限控制、输入过滤、        │
│ 上下文注入的核心扩展点。              │
│                                     │
│ [📊 看图解] [📄 看文档] [以后不提示] │
└─────────────────────────────────────┘
```

### 数据形态变化高亮

在关键转换点，用"数据变形动画"展示：
- 用户消息进入 → 变成 Message 对象
- Message 数组 → 变成 LLM 请求（token 化动画）
- LLM 响应流 → 聚合成 assistant message
- Tool call → 解析为工具执行 → 结果回到日志

### 耗时热力图

完成后，图上节点的"温度"表示耗时占比：
- 红色：耗时最长（通常是 LLM 调用）
- 黄色：中等
- 蓝色：快速

帮助用户识别性能瓶颈。

## MVP 范围

第一版实现：
1. ✅ 核心节点图（User → Inbox → PreStep → Step → LLM → Tools → End）
2. ✅ 实时事件驱动的节点状态变化
3. ✅ 基本边流动动画
4. ✅ 点击节点查看数据摘要
5. ✅ 完成后回放（scrubber + 播放控制）
6. ✅ waterfall 链展开（显示监听器数量和顺序）
7. ✅ 与 Trajectory 基本联动（点击跳转）
8. ⏳ 数据 diff 视图
9. ⏳ 耗时热力图
10. ⏳ 教学卡片自动提示
11. ⏳ 多 step 导航
12. ⏳ 完整 JSON 数据查看
