import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { SourceAnalyzer } from './host/source-analyzer.ts'
import { DiagramEngine } from './host/diagram-engine.ts'
import type { DiagramType } from './types.ts'

export const name = 'arch-tutor'

/** Wait for the webserver service so routes register reliably. */
export const inject = ['webServer'] as const

export interface Config {
  readonly dshSourcePath?: string
  readonly defaultView?: string
}

interface WebServerLike {
  register(route: {
    kind: 'exact' | 'prefix'
    path: string
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }): () => void
}

export function apply(ctx: Context, config: Config): void {
  const analyzer = new SourceAnalyzer(config.dshSourcePath)
  const engine = new DiagramEngine(analyzer)

  ctx.effect(() => {
    const webServer = ctx.get('webServer') as WebServerLike | undefined
    if (!webServer) {
      ctx.logger?.warn?.('arch-tutor: webServer service unavailable, routes not registered')
      return () => {}
    }

    const disposeRoute = webServer.register({
      kind: 'prefix',
      path: '/api/arch-tutor',
      handler: async (req: IncomingMessage, res: ServerResponse) => {
        try {
          const url = new URL(req.url ?? '/', 'http://localhost')
          const path = url.pathname.replace(/^\/api\/arch-tutor/, '')

          if (req.method === 'GET' && (path === '/diagram' || path === '/diagram/')) {
            const type = (url.searchParams.get('type') || 'package-architecture') as DiagramType
            const focus = url.searchParams.get('focus') ?? undefined
            const result = await engine.build(type, focus)
            res.writeHead(200, { 'content-type': 'application/json' })
            res.end(JSON.stringify(result))
            return
          }

          if (req.method === 'GET' && path.startsWith('/drill/')) {
            const pkgName = decodeURIComponent(path.slice('/drill/'.length))
            const result = await engine.drillDown(pkgName)
            res.writeHead(200, { 'content-type': 'application/json' })
            res.end(JSON.stringify(result))
            return
          }

          if (req.method === 'GET' && path.startsWith('/node/')) {
            const nodeId = decodeURIComponent(path.slice('/node/'.length))
            const details = engine.getNodeDetails(nodeId)
            if (!details) {
              res.writeHead(404, { 'content-type': 'application/json' })
              res.end(JSON.stringify({ error: 'not found' }))
              return
            }
            res.writeHead(200, { 'content-type': 'application/json' })
            res.end(JSON.stringify(details))
            return
          }

          if (req.method === 'GET' && (path === '/packages' || path === '/packages/')) {
            await analyzer.initialize()
            res.writeHead(200, { 'content-type': 'application/json' })
            res.end(JSON.stringify(analyzer.getPackages()))
            return
          }

          res.writeHead(404, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: 'not found', path }))
        } catch (error) {
          res.writeHead(500, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }))
        }
      },
    })

    ctx.logger?.info?.('arch-tutor: HTTP routes registered at /api/arch-tutor')

    return disposeRoute
  }, 'arch-tutor: http routes')

  void analyzer.initialize().then(() => {
    ctx.logger?.info?.(`arch-tutor: source analysis complete (${analyzer.getPackages().length} packages)`)
  }).catch((error: unknown) => {
    ctx.logger?.warn?.(`arch-tutor: source analysis failed: ${String(error)}`)
  })
}
