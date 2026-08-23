# 功能：概念脑图（规划中）

## 目标

将 dsh 的概念体系组织为可交互的脑图，每个概念节点附带简洁说明、类比、代码引用。初学者可以从"什么是 dsh"开始，逐层展开到最细节的概念。

## 概念层级（初步）

```
DSH (DeepSeek Harness)
├── Cordis 框架
│   ├── Plugin（插件）
│   ├── Context（上下文）
│   ├── Service（服务）
│   ├── inject（依赖注入）
│   └── Events（事件）
│       ├── emit
│       ├── waterfall
│       ├── parallel
│       └── serial
├── Agent 系统
│   ├── Agent
│   ├── Session（会话日志）
│   ├── Turn（轮次）
│   ├── Step（步骤）
│   ├── Inbox
│   ├── Agent Loop
│   └── Preset
├── 能力 Seam
│   ├── LLM
│   ├── Tools
│   ├── Filesystem
│   ├── Shell
│   ├── Subprocess
│   └── Subagent
├── 会话事件
│   ├── user/message
│   ├── assistant/message
│   ├── assistant/chunk
│   ├── tool/call
│   ├── tool/result
│   ├── turn/start|end
│   └── step/start|end
├── 前端
│   ├── Slot 系统
│   ├── Conversation Node
│   ├── Runtime
│   └── UI Plugins
└── 扩展
    ├── 添加模型
    ├── 添加工具
    ├── 添加插件
    └── Hook 系统
```

## 节点内容

每个概念节点展开后显示：

1. **一句话定义**：简洁准确
2. **类比**：生活化比喻
3. **为什么需要**：解决什么问题
4. **代码示例**：最小可用示例（如适用）
5. **关键 API**：相关 ctx key / 事件名
6. **关联概念**：跳转到相关脑图节点
7. **源码链接**：定义位置
8. **"问 AI"按钮**：划词或整体提问

## 技术方案

- 渲染：React Flow（脑图布局，自定义节点）
- 数据源：
  - 手工编写的概念体系（YAML/JSON 定义）
  - 自动从文档和源码中补充的链接
  - 模型可以动态添加解释性节点（标注为 AI 生成）
- 布局：d3-hierarchy 或 elkjs 计算树布局
- 交互：折叠/展开、拖拽、搜索、缩放

## 模型增强

- 用户提问后，模型可以在脑图中"插入"解释节点
- 这些节点有特殊样式（AI 生成标识）
- 可以"采纳"到概念图中或"丢弃"

## MVP 之后

此功能规划在第二版或第三版实现。
