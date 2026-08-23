import { readFile, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { PackageInfo } from '../types.ts'

interface RawPackageJson {
  name?: string
  description?: string
  dependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  dsh?: {
    client?: { platform?: string }
  }
}

const PACKAGE_GROUP_META: Readonly<Record<string, { label: string; color: string; order: number }>> = {
  core: { label: 'Core', color: '#3b82f6', order: 0 },
  llm: { label: 'LLM', color: '#22c55e', order: 1 },
  tools: { label: 'Tools', color: '#f59e0b', order: 2 },
  session: { label: 'Session', color: '#8b5cf6', order: 3 },
  fs: { label: 'Filesystem', color: '#06b6d4', order: 4 },
  shell: { label: 'Shell', color: '#f97316', order: 5 },
  terminal: { label: 'Terminal', color: '#ef4444', order: 6 },
  web: { label: 'Web', color: '#ec4899', order: 7 },
  client: { label: 'Client UI', color: '#a855f7', order: 8 },
  host: { label: 'Host', color: '#64748b', order: 9 },
  api: { label: 'API', color: '#14b8a6', order: 10 },
  storage: { label: 'Storage', color: '#78716c', order: 11 },
  credentials: { label: 'Credentials', color: '#dc2626', order: 12 },
  settings: { label: 'Settings', color: '#65a30d', order: 13 },
  sandbox: { label: 'Sandbox', color: '#ca8a04', order: 14 },
  subagent: { label: 'Subagent', color: '#7c3aed', order: 15 },
  workflow: { label: 'Workflow', color: '#0891b2', order: 16 },
  plan: { label: 'Plan', color: '#4f46e5', order: 17 },
  goal: { label: 'Goal', color: '#059669', order: 18 },
  skill: { label: 'Skill', color: '#d946ef', order: 19 },
  mcp: { label: 'MCP', color: '#0d9488', order: 20 },
  typert: { label: 'Typert', color: '#6366f1', order: 21 },
  bundle: { label: 'Bundle', color: '#475569', order: 22 },
  boot: { label: 'Boot', color: '#52525b', order: 23 },
  util: { label: 'Utilities', color: '#a1a1aa', order: 24 },
  runtime: { label: 'Runtime', color: '#71717a', order: 25 },
}

const KNOWN_CTX_KEYS: Readonly<Record<string, string>> = {
  '@deepseek-ai/dsh-session': 'sessions',
  '@deepseek-ai/dsh-agent': 'agents',
  '@deepseek-ai/dsh-agent-loop': 'agentLoop',
  '@deepseek-ai/dsh-tools': 'tools',
  '@deepseek-ai/dsh-llm': 'llm',
  '@deepseek-ai/dsh-fs': 'fs',
  '@deepseek-ai/dsh-shell': 'shell',
  '@deepseek-ai/dsh-terminal': 'terminals',
  '@deepseek-ai/dsh-web': 'web',
  '@deepseek-ai/dsh-storage-domain': 'storageDomain',
  '@deepseek-ai/dsh-settings': 'settings',
  '@deepseek-ai/dsh-credentials': 'credentials',
  '@deepseek-ai/dsh-subagent': 'subagents',
  '@deepseek-ai/dsh-workflow': 'workflows',
  '@deepseek-ai/dsh-sandbox': 'sandbox',
  '@deepseek-ai/dsh-jobs': 'jobs',
  '@deepseek-ai/dsh-skill': 'skills',
}

function detectDshRoot(): string | undefined {
  const candidates = [
    process.env.DSH_SOURCE_PATH,
    resolve(process.cwd(), 'deepseek-harness'),
    resolve(process.cwd(), '../deepseek-harness'),
    resolve(process.cwd(), '../../deepseek-harness'),
  ]
  for (const candidate of candidates) {
    if (candidate && existsSync(join(candidate, 'packages'))) return candidate
  }
  const here = dirname(fileURLToPath(import.meta.url))
  const fromLib = resolve(here, '..', '..', '..', 'deepseek-harness')
  if (existsSync(join(fromLib, 'packages'))) return fromLib
  return undefined
}

export class SourceAnalyzer {
  private packages: PackageInfo[] = []
  private initialized = false
  private initPromise: Promise<void> | null = null

  constructor(private readonly dshRoot?: string) {}

  private resolveRoot(): string {
    if (this.dshRoot && existsSync(join(this.dshRoot, 'packages'))) {
      return this.dshRoot
    }
    const detected = detectDshRoot()
    if (detected) return detected
    throw new Error(
      'dsh-arch-tutor: cannot locate dsh source tree. Set dshSourcePath config or DSH_SOURCE_PATH env var.',
    )
  }

  async initialize(): Promise<void> {
    if (this.initialized) return
    if (this.initPromise) return this.initPromise
    this.initPromise = this.scan()
    await this.initPromise
    this.initialized = true
  }

  private async scan(): Promise<void> {
    const root = this.resolveRoot()
    const packagesDir = join(root, 'packages')
    const groups = await readdir(packagesDir)
    const all: PackageInfo[] = []

    for (const group of groups) {
      const groupPath = join(packagesDir, group)
      const groupStat = await stat(groupPath).catch(() => null)
      if (!groupStat?.isDirectory()) continue
      if (group === 'test-support' || group === 'examples' || group === 'experimental') continue

      const entries = await readdir(groupPath)
      for (const entry of entries) {
        const pkgPath = join(groupPath, entry)
        const pkgJsonPath = join(pkgPath, 'package.json')
        if (!existsSync(pkgJsonPath)) continue
        const pkgStat = await stat(pkgPath).catch(() => null)
        if (!pkgStat?.isDirectory()) continue

        try {
          const raw = JSON.parse(await readFile(pkgJsonPath, 'utf8')) as RawPackageJson
          if (!raw.name || !raw.name.startsWith('@deepseek-ai/dsh-')) continue
          if (raw.name.includes('test') || raw.name.includes('mock') || raw.name.includes('demo')) continue

          const deps = new Set<string>()
          for (const dep of Object.keys(raw.dependencies ?? {})) {
            if (dep.startsWith('@deepseek-ai/dsh-')) deps.add(dep)
          }
          for (const dep of Object.keys(raw.peerDependencies ?? {})) {
            if (dep.startsWith('@deepseek-ai/dsh-')) deps.add(dep)
          }

          const shortName = raw.name.replace('@deepseek-ai/dsh-', '')
          all.push({
            name: raw.name,
            shortName,
            group,
            path: `packages/${group}/${entry}`,
            description: raw.description ?? '',
            ctxKey: KNOWN_CTX_KEYS[raw.name],
            dependencies: [...deps].sort(),
          })
        } catch {
          // skip unreadable packages
        }
      }
    }

    this.packages = all
  }

  getPackages(): readonly PackageInfo[] {
    return this.packages
  }

  getPackage(name: string): PackageInfo | undefined {
    return this.packages.find(p => p.name === name || p.shortName === name)
  }

  getGroups(): readonly { name: string; label: string; color: string; packages: PackageInfo[] }[] {
    const groups = new Map<string, PackageInfo[]>()
    for (const pkg of this.packages) {
      const arr = groups.get(pkg.group) ?? []
      arr.push(pkg)
      groups.set(pkg.group, arr)
    }
    return [...groups.entries()]
      .map(([name, packages]) => ({
        name,
        label: PACKAGE_GROUP_META[name]?.label ?? name,
        color: PACKAGE_GROUP_META[name]?.color ?? '#94a3b8',
        packages: packages.sort((a, b) => a.shortName.localeCompare(b.shortName)),
      }))
      .sort((a, b) => {
        const oa = PACKAGE_GROUP_META[a.name]?.order ?? 99
        const ob = PACKAGE_GROUP_META[b.name]?.order ?? 99
        return oa - ob
      })
  }

  getGroupColor(group: string): string {
    return PACKAGE_GROUP_META[group]?.color ?? '#94a3b8'
  }

  getRoot(): string {
    return this.resolveRoot()
  }

  async readPackageSource(pkg: PackageInfo, file = 'src/index.ts'): Promise<string | undefined> {
    const root = this.resolveRoot()
    const filePath = join(root, pkg.path, file)
    if (!existsSync(filePath)) return undefined
    return readFile(filePath, 'utf8')
  }
}
