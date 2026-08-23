import type {
  CodeReference,
  DiagramResult,
  DiagramType,
  GraphEdge,
  GraphModel,
  GraphNode,
  PackageInfo,
} from '../types.ts'
import type { SourceAnalyzer } from './source-analyzer.ts'
import { emitMermaid, emitMermaidSequence, type FlowDirection, type SequenceStep } from './mermaid-emitter.ts'

const GROUP_DESCRIPTIONS: Readonly<Record<string, string>> = {
  core: '产品 API 主干：会话日志、提示词组装、工具注册表、agent 接口和驱动循环',
  llm: '模型能力：Service Definition / Consumer + provider 适配器',
  fs: '文件系统能力 seam：本地/远程文件系统抽象',
  shell: 'Shell 执行能力 seam：bash/pwsh 后端',
  terminal: '持久化终端会话',
  web: '网页访问能力：search/fetch provider 注册',
  session: '持久化会话数据：projection、标题、遥测',
  storage: 'KV 存储抽象及 JSON/SQLite 后端',
  client: '浏览器客户端：运行时、UI 插件、连接层',
  host: 'HTTP 服务器、API 网关、web 启动逻辑',
  api: '远程 BFF 组装和 Typert RPC 网关',
  subagent: '子 agent 能力：委派、fork、子任务',
  workflow: '工作流能力：worker-thread provider + tool consumer',
  sandbox: '沙箱执行限制（landlock 等）',
  credentials: '凭据/授权能力：环境变量/.env provider',
  settings: '用户设置能力：文件 provider',
  mcp: 'Model Context Protocol 集成',
  typert: '类型图生成器、加载器和运行时注册表',
  bundle: '可安装的 dsh profile patch-layer 组合包',
  boot: '共享 app-bin 启动胶水',
  plan: 'Plan 模式：作为已记录状态',
  goal: '目标管理：通过 agent/* 续跑',
  skill: 'Skill provider 注册和 catalog/loader tool',
  compaction: '上下文压缩能力',
  hooks: 'Claude Code/Codex hook 桥接',
  interaction: '审批/交互能力、权限、命令、ask-user',
  jobs: '后台任务注册和管理',
  guard: '循环卫生和工具超时插件',
  identity: '匿名身份',
  schedule: '定时任务',
  spill: '溢出管理',
  context: '请求上下文插件',
  extensions: '扩展点',
  feedback: '用户反馈',
  lsp: 'Language Server 能力',
  subprocess: '子进程能力 + 本地进程树 provider',
  workspace: '工作区管理',
  todo: 'todo_write 工具',
  attachment: '附件处理',
  preset: '按会话组合 agent preset',
  e2b: 'E2B 沙箱 POC',
  sdk: 'JSON-RPC 协议、server、TypeScript client',
  acp: 'Agent Client Protocol server',
  code: 'Code Mode 运行时',
}

const PACKAGE_ANALOGIES: Readonly<Record<string, string>> = {
  session: '餐厅的流水账——每一笔订单都记录在案，不可篡改，是唯一真源',
  agent: '行政总厨的工位牌——定义了厨师长能做什么（接口），不关心谁来做',
  'agent-loop': '行政总厨本人——接单、分配工位、检查出品、决定下一步做什么',
  tools: '厨具仓库——每个工具注册自己的 schema 和执行函数，agent 按需取用',
  llm: '后厨与供应商之间的标准化订单口——不管供应商是谁，下单格式统一',
  fs: '标准化食材仓库接口——不管是本地冷库还是远程仓储，存取方式一致',
  shell: '标准化炉灶接口——煤气灶或电磁炉都能加热，可随时替换',
  web: '采购部——可以搜索和获取外部信息',
  'client-runtime': '餐厅的前厅管理系统——管理桌位、菜单展示、服务员调度',
  storage: '档案室的文件柜系统——不同材质的柜子（JSON/SQLite）但存取接口一致',
}

export class DiagramEngine {
  constructor(private readonly analyzer: SourceAnalyzer) {}

  async build(type: DiagramType, focus?: string): Promise<DiagramResult> {
    await this.analyzer.initialize()
    let graph: GraphModel
    // Wide diagrams (many groups/nodes spread horizontally in TB) use LR so
    // Mermaid stacks subgraphs vertically, fitting a narrow panel.
    let direction: FlowDirection = 'TB'
    switch (type) {
      case 'package-architecture':
        graph = this.buildPackageArchitecture(focus)
        direction = 'LR'
        break
      case 'core-flow':
        graph = this.buildCoreFlow()
        break
      case 'event-sequence':
        return this.buildEventSequence()
      case 'class-hierarchy':
        graph = this.buildClassHierarchy()
        break
      case 'capability-seams':
        graph = this.buildCapabilitySeams()
        direction = 'LR'
        break
      case 'state-machine':
        graph = this.buildStateMachine()
        break
      default:
        graph = this.buildPackageArchitecture(focus)
        direction = 'LR'
    }
    return { mermaid: emitMermaid(graph, direction), graph, diagramType: type }
  }

  async drillDown(packageName: string): Promise<DiagramResult> {
    await this.analyzer.initialize()
    const pkg = this.analyzer.getPackage(packageName)
    if (!pkg) {
      return this.build('package-architecture')
    }
    const graph = this.buildPackageDetail(pkg)
    return {
      mermaid: emitMermaid(graph, 'LR'),
      graph,
      diagramType: 'package-architecture',
    }
  }

  getNodeDetails(nodeId: string): NodeDetails | undefined {
    const pkg = this.analyzer.getPackage(nodeId)
    if (!pkg) return undefined
    return {
      id: pkg.name,
      label: pkg.shortName,
      kind: 'package' as const,
      description: pkg.description,
      group: pkg.group,
      ctxKey: pkg.ctxKey,
      analogy: PACKAGE_ANALOGIES[pkg.shortName] ?? PACKAGE_ANALOGIES[pkg.name] ?? '',
      codeRefs: [{ package: pkg.name, path: `${pkg.path}/src/index.ts` }],
      dependencies: pkg.dependencies,
      groupDescription: GROUP_DESCRIPTIONS[pkg.group],
    }
  }

  private buildPackageArchitecture(focusGroup?: string): GraphModel {
    const groups = this.analyzer.getGroups()
    const nodes: GraphNode[] = []
    const edges: GraphEdge[] = []

    const relevantGroups = focusGroup
      ? groups.filter(g => g.name === focusGroup)
      : groups.filter(g => isMajorGroup(g.name))

    for (const group of relevantGroups) {
      if (!focusGroup) {
        nodes.push({
          id: `group-${group.name}`,
          label: group.label,
          kind: 'package-group',
          group: undefined,
          description: GROUP_DESCRIPTIONS[group.name] ?? '',
          properties: { color: group.color },
        })
      }

      for (const pkg of group.packages) {
        if (!focusGroup && !isSignificantPackage(pkg)) continue
        nodes.push({
          id: pkg.name,
          label: pkg.shortName,
          kind: 'package',
          group: focusGroup ? undefined : group.label,
          description: pkg.description,
          analogy: PACKAGE_ANALOGIES[pkg.shortName],
          properties: pkg.ctxKey ? { ctxKey: pkg.ctxKey } : undefined,
          codeRefs: [{ package: pkg.name, path: `${pkg.path}/src/index.ts` }],
        })
      }
    }

    const allPackages = new Set(this.analyzer.getPackages().map(p => p.name))
    for (const pkg of this.analyzer.getPackages()) {
      if (!nodes.some(n => n.id === pkg.name)) continue
      for (const dep of pkg.dependencies) {
        if (!allPackages.has(dep)) continue
        if (!nodes.some(n => n.id === dep)) continue
        edges.push({ source: pkg.name, target: dep, kind: 'imports' })
      }
    }

    if (!focusGroup) {
      for (const group of relevantGroups) {
        const groupDeps = new Set<string>()
        for (const pkg of group.packages) {
          if (!isSignificantPackage(pkg)) continue
          for (const dep of pkg.dependencies) {
            const depPkg = this.analyzer.getPackage(dep)
            if (depPkg && isSignificantPackage(depPkg) && depPkg.group !== group.name) {
              groupDeps.add(depPkg.group)
            }
          }
        }
        for (const depGroup of groupDeps) {
          if (relevantGroups.some(g => g.name === depGroup)) {
            edges.push({
              source: `group-${group.name}`,
              target: `group-${depGroup}`,
              kind: 'depends-on',
            })
          }
        }
      }
    }

    return {
      nodes,
      edges: dedupeEdges(edges),
      metadata: {
        title: focusGroup ? `${focusGroup} 包详情` : 'DSH 包架构总览',
        description: focusGroup
          ? `${focusGroup} 组内的包及其依赖关系`
          : 'DeepSeek Harness 的包分组架构。点击包节点查看详情，双击深入子系统。',
        type: 'package-architecture',
        focusPath: focusGroup ? ['architecture', focusGroup] : ['architecture'],
      },
    }
  }

  private buildPackageDetail(pkg: PackageInfo): GraphModel {
    const nodes: GraphNode[] = []
    const edges: GraphEdge[] = []

    nodes.push({
      id: pkg.name,
      label: pkg.shortName,
      kind: 'package',
      description: pkg.description,
      properties: pkg.ctxKey ? { ctxKey: pkg.ctxKey } : {},
      codeRefs: [{ package: pkg.name, path: `${pkg.path}/src/index.ts` }],
    })

    for (const depName of pkg.dependencies) {
      const dep = this.analyzer.getPackage(depName)
      if (!dep) continue
      nodes.push({
        id: dep.name,
        label: dep.shortName,
        kind: 'package',
        group: dep.group,
        description: dep.description,
        properties: dep.ctxKey ? { ctxKey: dep.ctxKey } : {},
      })
      edges.push({ source: pkg.name, target: dep.name, kind: 'imports', label: 'depends on' })
    }

    const dependents = this.analyzer.getPackages()
      .filter(p => p.dependencies.includes(pkg.name))
      .slice(0, 8)
    for (const dep of dependents) {
      if (!nodes.some(n => n.id === dep.name)) {
        nodes.push({
          id: dep.name,
          label: dep.shortName,
          kind: 'package',
          group: dep.group,
          description: `依赖 ${pkg.shortName}`,
        })
      }
      edges.push({ source: dep.name, target: pkg.name, kind: 'imports', label: 'uses' })
    }

    return {
      nodes,
      edges: dedupeEdges(edges),
      metadata: {
        title: `${pkg.shortName} 包详情`,
        description: pkg.description,
        type: 'package-architecture',
        focusPath: ['architecture', pkg.group, pkg.shortName],
      },
    }
  }

  private buildCoreFlow(): GraphModel {
    const nodes: GraphNode[] = [
      { id: 'user', label: 'User', kind: 'user' },
      { id: 'inbox', label: 'Inbox', kind: 'data', description: 'next-turn / next-step 队列' },
      { id: 'prestep', label: 'agent/pre-step', kind: 'event', description: 'waterfall：可 reject 或修改消息' },
      { id: 'steppstart', label: 'step/start', kind: 'event' },
      { id: 'sysprompt', label: 'System Prompt', kind: 'service', properties: { ctxKey: 'systemPrompt' } },
      { id: 'request', label: 'agent/request', kind: 'event', description: 'waterfall：可替换 LLM 配置' },
      { id: 'llm', label: 'LLM Provider', kind: 'model', properties: { ctxKey: 'llm' } },
      { id: 'assistant', label: 'assistant/message', kind: 'event' },
      { id: 'tools', label: 'Tools Registry', kind: 'tool', properties: { ctxKey: 'tools' } },
      { id: 'toolresult', label: 'tool/result', kind: 'event' },
      { id: 'stepend', label: 'step/end', kind: 'event' },
      { id: 'turnend', label: 'turn/end', kind: 'event' },
      { id: 'sessionlog', label: 'Session Log', kind: 'data', properties: { ctxKey: 'sessions' }, description: '仅追加事件日志，唯一真源' },
    ]
    const edges: GraphEdge[] = [
      { source: 'user', target: 'inbox', kind: 'data-flow', label: 'send/followup' },
      { source: 'inbox', target: 'prestep', kind: 'data-flow', label: 'claim' },
      { source: 'prestep', target: 'steppstart', kind: 'data-flow', label: 'enter' },
      { source: 'steppstart', target: 'sysprompt', kind: 'calls' },
      { source: 'sysprompt', target: 'request', kind: 'data-flow' },
      { source: 'request', target: 'llm', kind: 'data-flow', label: 'LlmCallConfig' },
      { source: 'llm', target: 'assistant', kind: 'data-flow', label: 'stream chunks' },
      { source: 'assistant', target: 'tools', kind: 'calls', label: 'tool_calls' },
      { source: 'tools', target: 'toolresult', kind: 'data-flow' },
      { source: 'toolresult', target: 'request', kind: 'data-flow', label: 'another step' },
      { source: 'assistant', target: 'stepend', kind: 'data-flow', label: 'no tool calls' },
      { source: 'stepend', target: 'turnend', kind: 'data-flow' },
      { source: 'prestep', target: 'turnend', kind: 'data-flow', label: 'reject' },
      { source: 'turnend', target: 'sessionlog', kind: 'data-flow' },
    ]
    return {
      nodes,
      edges,
      metadata: {
        title: '核心请求流转',
        description: '一次 Turn 的完整生命周期：从用户输入到模型响应、工具调用、日志持久化。',
        type: 'core-flow',
        focusPath: ['core-flow'],
      },
    }
  }

  private buildEventSequence(): DiagramResult {
    const steps: SequenceStep[] = [
      { type: 'message', from: 'User', to: 'Inbox', label: 'followup(message)' },
      { type: 'message', from: 'AgentLoop', to: 'Inbox', label: 'claim(next-turn + next-step)' },
      { type: 'message', from: 'AgentLoop', to: 'PreStep', label: 'agent/pre-step (waterfall)' },
      { type: 'note', from: 'PreStep', label: '监听器可 reject/enter/修改消息' },
      { type: 'message', from: 'PreStep', to: 'AgentLoop', label: 'PreStepDecision' },
      { type: 'message', from: 'AgentLoop', to: 'SessionLog', label: 'append step/start' },
      { type: 'message', from: 'AgentLoop', to: 'SystemPrompt', label: 'assemble sections + tool schemas' },
      { type: 'message', from: 'AgentLoop', to: 'Request', label: 'agent/request (waterfall)' },
      { type: 'message', from: 'Request', to: 'LLM', label: 'LlmCallConfig' },
      { type: 'activate', from: 'LLM', label: '' },
      { type: 'message', from: 'LLM', to: 'AgentLoop', label: 'assistant/chunk* (stream)', async: true },
      { type: 'message', from: 'LLM', to: 'AgentLoop', label: 'assistant/message' },
      { type: 'deactivate', from: 'LLM', label: '' },
      { type: 'message', from: 'AgentLoop', to: 'SessionLog', label: 'append assistant/message' },
      { type: 'note', from: 'AgentLoop', label: '若 message 含 tool_calls' },
      { type: 'message', from: 'AgentLoop', to: 'Tools', label: 'tools/pre-execute (waterfall)' },
      { type: 'message', from: 'Tools', to: 'Tool', label: 'execute()' },
      { type: 'message', from: 'Tool', to: 'AgentLoop', label: 'tool/result' },
      { type: 'message', from: 'AgentLoop', to: 'SessionLog', label: 'append tool/call, tool/result' },
      { type: 'note', from: 'AgentLoop', label: '循环：另一个 step' },
      { type: 'message', from: 'AgentLoop', to: 'SessionLog', label: 'append step/end, turn/end' },
    ]
    const graph: GraphModel = {
      nodes: [],
      edges: [],
      metadata: {
        title: 'Turn 时序图',
        description: '一次 Turn 中各组件的交互顺序。waterfall 事件可被监听器包装或短路。',
        type: 'event-sequence',
        focusPath: ['event-sequence'],
      },
    }
    return { mermaid: emitMermaidSequence(steps), graph, diagramType: 'event-sequence' }
  }

  private buildClassHierarchy(): GraphModel {
    const nodes: GraphNode[] = [
      { id: 'Context', label: 'Context', kind: 'class', description: '服务容器，插件通过 ctx.<key> 访问服务' },
      { id: 'Service', label: 'Service', kind: 'class', description: '服务基类，占据稳定的 ctx key' },
      { id: 'Agent', label: 'Agent', kind: 'class', description: '活跃 agent 句柄：send/followup/steer/inject/cancel' },
      { id: 'Session', label: 'Session', kind: 'class', description: '仅追加 SessionEvent 日志' },
      { id: 'ToolDefinition', label: 'ToolDefinition', kind: 'class', description: '面向模型的工具 schema + execute 函数' },
      { id: 'ConversationNodeDefinition', label: 'ConversationNodeDefinition', kind: 'class', description: 'Chat 业务功能状态机' },
      { id: 'AgentLoop', label: 'AgentLoop', kind: 'service', description: '默认 Agent 驱动器实现' },
      { id: 'AgentRegistry', label: 'AgentRegistry', kind: 'service', description: 'ctx.agents：活跃 agent 注册表' },
      { id: 'LlmService', label: 'LlmService', kind: 'service', description: 'ctx.llm：模型适配器 seam' },
      { id: 'ToolRegistry', label: 'ToolRegistry', kind: 'service', description: 'ctx.tools：工具注册表' },
    ]
    const edges: GraphEdge[] = [
      { source: 'Service', target: 'Context', kind: 'extends' },
      { source: 'AgentLoop', target: 'Service', kind: 'extends' },
      { source: 'AgentRegistry', target: 'Service', kind: 'extends' },
      { source: 'LlmService', target: 'Service', kind: 'extends' },
      { source: 'ToolRegistry', target: 'Service', kind: 'extends' },
      { source: 'AgentLoop', target: 'Agent', kind: 'calls', label: 'drives' },
      { source: 'Agent', target: 'Session', kind: 'calls', label: 'owns log' },
      { source: 'AgentLoop', target: 'LlmService', kind: 'calls' },
      { source: 'AgentLoop', target: 'ToolRegistry', kind: 'calls' },
      { source: 'ToolRegistry', target: 'ToolDefinition', kind: 'provides' },
    ]
    return {
      nodes,
      edges,
      metadata: {
        title: '核心类关系',
        description: 'dsh 核心类型之间的关系。Service 是所有服务的基类，Agent 驱动 Session。',
        type: 'class-hierarchy',
        focusPath: ['class-hierarchy'],
      },
    }
  }

  private buildCapabilitySeams(): GraphModel {
    const seams = [
      { id: 'seam-llm', label: 'LLM', ctxKey: 'llm', providers: ['DeepSeek', 'OpenAI-compatible'], consumers: ['agent-loop'] },
      { id: 'seam-fs', label: 'FileSystem', ctxKey: 'fs', providers: ['local-fs', 'e2b-fs'], consumers: ['tool-fs'] },
      { id: 'seam-shell', label: 'Shell', ctxKey: 'shell', providers: ['bash-local', 'pwsh-local'], consumers: ['tool-bash'] },
      { id: 'seam-web', label: 'Web', ctxKey: 'web', providers: ['search', 'fetch'], consumers: ['tool-web'] },
      { id: 'seam-subagent', label: 'Subagent', ctxKey: 'subagents', providers: ['fork', 'delegate'], consumers: ['tool-subagent'] },
      { id: 'seam-storage', label: 'Storage', ctxKey: 'storageDomain', providers: ['json', 'sqlite'], consumers: ['session-persistence'] },
    ]
    const nodes: GraphNode[] = []
    const edges: GraphEdge[] = []
    for (const seam of seams) {
      nodes.push({
        id: seam.id,
        label: seam.label,
        kind: 'service',
        properties: { ctxKey: seam.ctxKey },
        description: `ctx.${seam.ctxKey} 能力 seam`,
      })
      for (const p of seam.providers) {
        const pid = `provider-${seam.ctxKey}-${p}`
        nodes.push({ id: pid, label: p, kind: 'plugin', group: 'Providers' })
        edges.push({ source: pid, target: seam.id, kind: 'provides' })
      }
      for (const c of seam.consumers) {
        const cid = `consumer-${seam.ctxKey}-${c}`
        nodes.push({ id: cid, label: c, kind: 'tool', group: 'Consumers' })
        edges.push({ source: cid, target: seam.id, kind: 'consumes' })
      }
    }
    return {
      nodes,
      edges,
      metadata: {
        title: '能力 Seam 架构',
        description: '每个 seam 由 Service Definition（菱形）、Provider（实现）和 Consumer（使用方）三者组成。替换 Provider 即可改变整个产品行为。',
        type: 'capability-seams',
        focusPath: ['capability-seams'],
      },
    }
  }

  private buildStateMachine(): GraphModel {
    const nodes: GraphNode[] = [
      { id: 'idle', label: 'idle', kind: 'system', description: '无 driver 活动' },
      { id: 'running', label: 'running', kind: 'system', description: 'driver 正在排空（可能跨多个 turn）' },
      { id: 'turn-open', label: 'turn open', kind: 'event' },
      { id: 'step-open', label: 'step open', kind: 'event' },
      { id: 'awaiting-llm', label: 'awaiting LLM', kind: 'model' },
      { id: 'awaiting-tool', label: 'awaiting tool', kind: 'tool' },
    ]
    const edges: GraphEdge[] = [
      { source: 'idle', target: 'running', kind: 'data-flow', label: 'wake input' },
      { source: 'running', target: 'turn-open', kind: 'data-flow', label: 'turn/start' },
      { source: 'turn-open', target: 'step-open', kind: 'data-flow', label: 'step/start' },
      { source: 'step-open', target: 'awaiting-llm', kind: 'data-flow', label: 'agent/request' },
      { source: 'awaiting-llm', target: 'awaiting-tool', kind: 'data-flow', label: 'tool_calls' },
      { source: 'awaiting-tool', target: 'step-open', kind: 'data-flow', label: 'next step' },
      { source: 'awaiting-llm', target: 'turn-open', kind: 'data-flow', label: 'no tool calls' },
      { source: 'step-open', target: 'turn-open', kind: 'data-flow', label: 'step/end' },
      { source: 'turn-open', target: 'running', kind: 'data-flow', label: 'turn/end (more work)' },
      { source: 'turn-open', target: 'idle', kind: 'data-flow', label: 'turn/end (quiesce)' },
    ]
    return {
      nodes,
      edges,
      metadata: {
        title: 'Agent 状态机',
        description: 'Agent 状态（idle/running）与 Turn/Step 生命周期。running 可能跨越多个连续排队的 turn。',
        type: 'state-machine',
        focusPath: ['state-machine'],
      },
    }
  }
}

function isMajorGroup(group: string): boolean {
  return ['core', 'llm', 'fs', 'shell', 'web', 'session', 'client', 'host', 'api', 'subagent', 'workflow', 'storage', 'tools', 'terminal'].includes(group)
}

function isSignificantPackage(pkg: PackageInfo): boolean {
  const significant = [
    'session', 'agent', 'agent-loop', 'tools', 'system-prompt', 'scope',
    'llm', 'fs', 'shell', 'web', 'terminal', 'subagent', 'workflow',
    'client-runtime', 'host-webserver', 'apiproxy', 'storage-domain',
    'sandbox', 'credentials', 'settings', 'preset', 'plan', 'goal',
    'skill', 'mcp', 'jobs', 'hooks', 'interaction',
  ]
  return significant.includes(pkg.shortName)
}

function dedupeEdges(edges: GraphEdge[]): GraphEdge[] {
  const seen = new Set<string>()
  const result: GraphEdge[] = []
  for (const edge of edges) {
    const key = `${edge.source}->${edge.target}:${edge.kind}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(edge)
  }
  return result
}

export interface NodeDetails {
  id: string
  label: string
  kind: string
  description: string
  group?: string | undefined
  ctxKey?: string | undefined
  analogy?: string | undefined
  codeRefs: CodeReference[]
  dependencies: readonly string[]
  groupDescription?: string | undefined
}
