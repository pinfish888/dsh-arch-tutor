# 功能：插件依赖树可视化（规划中）

## 目标

展示 dsh 启动时加载的所有 Cordis 插件、它们的依赖关系、服务提供/消费关系、事件生产/消费关系。帮助开发者理解"我的 dsh 到底加载了什么"。

## 核心视图

### 1. 插件树（Tree Layout）

按 profile → bundle → 插件 的层级展示：
- 根节点：当前 profile（如 web / headless）
- 第二层：bundle（dsh-base, dsh-web-app, 用户插件）
- 第三层：各插件条目
- 颜色：启用/禁用/错误状态
- 图标：插件类型（service / tool / UI / hook / preset）

### 2. 服务依赖图（Force Graph）

展示 `ctx.xxx` 服务的依赖关系：
- 节点：Cordis 服务（ctx.sessions, ctx.llm, ctx.tools...）
- 边：`inject` 声明（A inject B → A 依赖 B）
- 节点大小：被依赖次数（入度）
- 聚类：按 package group 分组
- 交互：悬停高亮依赖路径

### 3. 事件流图（Bipartite Graph）

二分图展示事件生产/消费：
- 左侧：事件名（turn/start, agent/pre-step, tool/call...）
- 右侧：插件
- 边：生产（emit/waterfall/parallel/serial）或消费（on）
- 边样式：实线=生产，虚线=消费，颜色=事件模式

### 4. 插件详情面板

点击插件展示：
- 包名、版本、描述
- 提供的服务（ctx key）
- inject 的依赖
- 注册的事件监听器
- 注册的工具（如适用）
- 注册的 UI slot
- 配置项 schema
- 启用/禁用状态和原因
- 源码路径

## 技术方案

- 主视图：React Flow（树布局 + 自定义节点）
- 依赖图：Cytoscape.js（力导向，cose 布局）
- 数据来源：
  - 运行时：遍历 Cordis registry、services、event listeners
  - 静态：解析 `inject` 导出、`ctx.on()` 调用
  - 配置：解析 cordis.patch.yml 的 disabled 状态

## 与其他功能的联动

- 从插件树节点 → 跳转到该插件的架构图
- 请求追踪时 → 高亮本次请求涉及的插件节点
- 插件依赖图节点 → 点击展示源码和文档

## MVP 之后

此功能规划在第二版实现。
