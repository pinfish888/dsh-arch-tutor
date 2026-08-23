# 技术选型

## 语言与运行时

| 选择 | 理由 |
|---|---|
| **TypeScript** | dsh 全栈 TypeScript，类型系统是其核心设计（声明合并、品牌化 ID、判别联合）。插件必须用 TS 才能与 dsh 的类型系统无缝集成。 |
| **ESM only** | dsh 约定 `"type": "module"`，所有包都是 ESM。插件必须遵循。 |
| **Node.js ^22.19 \|\| >=24** | 与 dsh engines 要求一致。 |

### 版本约束

- `typescript: ^6.0.3`（与 dsh 一致）
- `@deepseek-ai/cordis` 作为 peerDependency
- React 18（dsh web shell 提供，不重复打包）

## 图表渲染：混合方案

根据不同图的特性选择最合适的渲染引擎：

### 1. Mermaid — 静态架构图、时序图、类图

**用途**：整体架构图、时序图、类图、状态图、ER 图

**选择理由**：
- dsh 已在 devDependencies 中包含 `mermaid@11.16.0`，文档系统也在使用
- 文本驱动，天然适合模型生成——LLM 只需要输出 Mermaid 语法文本
- 支持图类型丰富：flowchart、sequenceDiagram、classDiagram、stateDiagram、erDiagram、gantt 等
- 内置主题和样式，开箱即用
- dsh 的 `verify-mermaid` 脚本已经在验证文档中的 Mermaid 图

**集成方式**：
- 在 client half 中动态 import mermaid（避免增大初始 bundle）
- Host half 负责生成 Mermaid 语法文本
- 模型刷新图 = 模型重新生成 Mermaid 文本

**局限性**：
- 动态交互有限（节点点击需要 postMessage  hack）
- 自定义动画能力弱
- 大规模图性能一般

### 2. Cytoscape.js — 动态请求流转、力导向依赖图

**用途**：请求流转实时动画、插件依赖力导向图、大规模网络图

**选择理由**：
- 专为图可视化设计，支持大量节点和边
- 丰富的布局算法（breadthfirst、cose、dagre、klay 等）
- 强大的样式系统（类 CSS 选择器）
- 内置动画支持：节点高亮、边的流动效果、数据变换动画
- 交互丰富：拖拽、缩放、框选、右键菜单
- 扩展生态：cytoscape-dagre（层次布局）、cytoscape-klay、cytoscape-popper（tooltip）

**集成方式**：
- 作为 client half 的 dependency 打包
- 请求追踪数据通过 SSE 实时推送到客户端
- Cytoscape 实例维护图状态，事件到达时添加/高亮节点和边

**关键动画效果**：
- 边的流动动画（数据从一个插件"流"向另一个）
- 节点脉冲高亮（当前正在处理的插件）
- 数据快照 diff 动画（数据在流转中如何变化）

**包**：`cytoscape@^3.30.0` + `cytoscape-dagre@^2.5.0`

### 3. React Flow (@xyflow/react) — 概念脑图、交互式节点图

**用途**：概念脑图、插件详情图、可拖拽编辑的节点图

**选择理由**：
- 节点和边都是 React 组件，可以完全自定义渲染
- 内置拖拽、缩放、小地图、控件
- 支持自定义节点，实现"节点内展示代码片段、概念说明、问答按钮"
- 脑图布局灵活，支持折叠/展开子树
- 活跃维护，社区成熟

**集成方式**：
- 作为 client half 的 dependency
- 自定义节点组件实现概念卡片、代码引用、划词触发

**包**：`@xyflow/react@^12.0.0`

### 渲染器选择决策树

```
需要展示什么图？
├── 静态结构/流程/时序 → Mermaid
│   ├── 架构总览图
│   ├── 事件时序图
│   ├── 类关系图
│   └── 状态机图
├── 实时动态/大规模网络 → Cytoscape
│   ├── 请求流转动画
│   ├── 插件依赖力导向图
│   ├── 事件传播路径
│   └── 大规模模块关系
└── 高度交互/自定义节点 → React Flow
    ├── 概念脑图
    ├── 插件详情卡片图
    └── 可折叠探索树
```

## 源码分析

### TypeScript AST 解析

| 选择 | 理由 |
|---|---|
| **TypeScript Compiler API** (`typescript`包) | dsh 本身就是 TypeScript 项目，用 TS 编译器 API 解析最准确。可以获取类型信息、接口声明、类继承关系、装饰器等。 |
| **ts-morph**（可选封装） | 对 TS compiler API 的友好封装，简化导航和操作。但增加依赖，MVP 可以直接用 compiler API。 |

**分析内容**：
- `declare module` 声明合并 → 发现服务和事件扩展
- `interface Context` 扩展 → 发现 ctx 上的服务
- `SessionEventMap` 扩展 → 发现会话事件类型
- class 继承/实现关系 → 类图
- 函数调用关系（有限的静态分析）→ 数据流参考
- import/export 关系 → 模块依赖图

### 文档解析

| 选择 | 理由 |
|---|---|
| **mdast-util-from-markdown** | dsh 已在使用（devDependency），解析 Markdown 为 AST |
| **gray-matter** 或直接解析 | 读取 Markdown frontmatter（i18n 配置等） |
| **js-yaml** | dsh 已在使用，解析 cordis.yml 和 patch 文件 |

**分析内容**：
- `docs/architecture.md` → 架构概述
- `docs/subsystems/*.md` → 各子系统说明
- `docs/cordis-api/` → Cordis API 参考
- 各包 `README.md` → 包级文档
- `cordis.patch.yml` / `cordis.yml` → 实际插件组合

### 运行时自省

不需要额外库，直接通过 Cordis API：
- `ctx.registry` → 插件注册表
- 遍历 `ctx` 上的服务 → 已注册服务
- `ctx.events` / `ctx.internal` → 事件监听器
- `ctx.get('serviceName')` → 检查服务是否存在

> **注意**：Cordis 的内部 API 可能有变动。需要适配 dsh vendor 的 Cordis 版本。运行时自省只读取公开可访问的结构，不依赖私有 API。

## AI / 模型集成

### Subagent 创建

复用 dsh 的 `ctx.agents` 服务创建教学 subagent：

```typescript
// 教学插件不创建持久会话，用一次性 headless agent
const handle = await ctx.agents.create({
  id: teachingSessionId,
  meta: { cwd: dshRootPath },
  options: { provider: 'deepseek', model: 'deepseek-chat' },
  setup: (agentCtx) => {
    // 在 agent 作用域注册教学专用工具：
    // - read_source: 读取 dsh 源码文件
    // - search_code: 搜索代码
    // - list_plugins: 列出运行时插件
    // - generate_diagram: 生成/更新图表
  },
})
```

### 流式回答

通过 dsh 的 SSE 通道将 subagent 的回答流式推送到浏览器。教学插件的 RPC 接口支持：

- `teaching.askQuestion()` → 返回 SSE 流
- `teaching.generateDiagram()` → 返回图数据（可能流式）
- `teaching.explainNode()` → 节点解释

### 上下文构建

教学 subagent 的系统提示词包含：
1. dsh 架构概述（从文档提取）
2. 当前图的结构和节点信息
3. 用户提问的上下文（选中的文本、所在节点/边）
4. 可用工具列表（读源码、搜索、列插件）
5. 输出格式指令（Mermaid 语法、简洁解释、类比要求）

## 前端框架与构建

| 选择 | 理由 |
|---|---|
| **React 18** | dsh web shell 提供，不重复打包 |
| **CSS Modules** | dsh 前端约定，使用 `--dsw-*` 设计 token |
| **Zustand + immer** | dsh client/runtime 使用的状态管理模式 |
| **Vite**（开发） | dsh web 应用使用 Vite |
| **tsdown**（构建） | dsh 包构建工具，生成 host 和 client 两个 bundle |

### 构建配置

插件需要构建两个产物：
1. `lib/index.js` — Host half（Node.js 端，Cordis 插件）
2. `lib/client.js` — Client half（浏览器端，通过 `/plugins/<id>/client.js` 加载）

参考 dsh client 包的 `tsdown.config.ts` 和 `tsdown.client.ts` 模式。

## 依赖清单（初步）

### dependencies
```json
{
  "cytoscape": "^3.30.0",
  "cytoscape-dagre": "^2.5.0",
  "@xyflow/react": "^12.0.0"
}
```

### peerDependencies
```json
{
  "@deepseek-ai/cordis": "^0.1.0",
  "@deepseek-ai/dsh-client-runtime": "workspace:^",
  "@deepseek-ai/dsh-client-ui-slots": "workspace:^",
  "react": "^18.2.0",
  "react-dom": "^18.2.0"
}
```

### devDependencies
```json
{
  "typescript": "^6.0.3",
  "tsdown": "^0.22.2",
  "mermaid": "^11.16.0",
  "@types/cytoscape": "^3.21.0",
  "@types/cytoscape-dagre": "^2.3.0",
  "@types/react": "^18.3.0",
  "@types/react-dom": "^18.3.0"
}
```

### 关于 Mermaid 的特殊处理

Mermaid 体积较大（~1MB+），不应该打包进 client bundle。两种方案：

1. **动态 import**：在需要渲染 Mermaid 图时才 `await import('mermaid')`，Vite 会自动 code split
2. **外部化 + CDN**：将 mermaid 标记为 external，从 CDN 加载

**推荐方案 1（动态 import）**，与 dsh 的模块化加载理念一致。Mermaid 实例在插件内部懒加载，不影响初始性能。

### Cytoscape vs React Flow 的体积考量

- Cytoscape: ~400KB gzipped
- React Flow: ~150KB gzipped

两者都在可接受范围。Cytoscape 用于核心的请求追踪功能，React Flow 用于脑图（后续版本）。MVP 可以只引入 Cytoscape + Mermaid，React Flow 等到脑图功能时再加。

## 不选择的技术及原因

| 技术 | 不选原因 |
|---|---|
| D3.js | 过于底层，开发成本高。Cytoscape 已经封装了图可视化的常用能力。 |
| G6/AntV | 中文生态好但与 React 集成不如 React Flow 自然，且 dsh 生态无先例。 |
| Vis.js | 维护不够活跃。 |
| LangChain | 教学插件的 AI 逻辑简单（subagent + 工具），不需要 LLM 框架的抽象层。直接用 dsh 的 agent 能力。 |
| Express/Fastify | 不需要独立 HTTP 服务器，通过 dsh 的 webserver + RPC 暴露能力。 |
| Webpack | dsh 用 Vite + tsdown，保持一致。 |

## 性能考量

### 大规模图渲染
- Cytoscape 支持画布虚拟化，只渲染可见区域节点
- Mermaid 图超过 500 节点时建议分页或折叠子图
- React Flow 内置虚拟化支持

### 实时事件流
- 请求追踪事件使用 `requestAnimationFrame` 批量更新（dsh 的 `animation-frame` publication 模式）
- 数据快照只保存引用，不深拷贝
- 事件缓冲：高频事件（如 `assistant/chunk`）合并渲染

### 源码分析缓存
- AST 解析结果缓存到内存（dsh 运行期间）
- 文件 mtime 检查，变化时重新解析
- 可选：持久化到 `$DSH_HOME/cache/teaching/`
