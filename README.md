# @deepseek-ai/dsh-arch-tutor

> Interactive architecture diagram tutor for DeepSeek Harness. Visualize dsh's package architecture, core request flow, event sequences, and class hierarchies as interactive Mermaid diagrams.

## Features

- **📦 Package Architecture** — Auto-scans the dsh source tree and generates a grouped dependency diagram of all packages
- **🔄 Core Flow** — Visualizes the turn/step lifecycle from user input through LLM to tool execution
- **📡 Event Sequence** — Sequence diagram of all events fired during a turn, including waterfall chains
- **🏗️ Class Hierarchy** — Core types and their relationships (Context, Service, Agent, Session, etc.)
- **🔌 Capability Seams** — Service Definition / Provider / Consumer relationships
- **⚙️ State Machine** — Agent lifecycle states (idle/running) and turn/step transitions
- **🖱️ Interactive** — Click nodes for details, drill into packages, view code references and analogies
- **🪟 Floating Window** — Draggable, resizable panel that sits atop the dsh web UI

## Installation

```sh
pnpm add @deepseek-ai/dsh-arch-tutor
```

Add to your profile's `cordis.patch.yml`:

```yaml
- insert:
    - id: arch-tutor
      name: '@deepseek-ai/dsh-arch-tutor'
```

For development, link the package and ensure dsh can resolve it. The plugin auto-detects the dsh source tree; set `DSH_SOURCE_PATH` if it cannot.

## Development

```sh
pnpm install
pnpm run build      # tsc declarations + tsdown bundle
pnpm run dev        # tsdown watch mode
pnpm test           # vitest
pnpm run typecheck  # tsc --noEmit
```

### Project Structure

```
src/
├── index.ts                      # Host plugin entry (Cordis apply + HTTP API)
├── invariant.ts                  # Runtime invariants
├── types.ts                      # Shared types (GraphModel, DiagramType, etc.)
├── host/
│   ├── source-analyzer.ts        # Scans packages/ directory, parses package.json
│   ├── diagram-engine.ts         # Builds GraphModel for each view, drill-down
│   └── mermaid-emitter.ts        # GraphModel → Mermaid text
└── client/
    ├── index.tsx                 # Client plugin entry, mounts floating window
    ├── FloatingWindow.tsx        # Draggable/resizable window chrome
    ├── ArchTutorPanel.tsx        # Main panel: toolbar, breadcrumbs, diagram, details
    └── MermaidRenderer.tsx       # Mermaid.js renderer with click handling
```

### HTTP API

The host plugin registers these endpoints on the dsh webserver:

| Endpoint | Description |
|---|---|
| `GET /api/arch-tutor/diagram?type=<view>` | Generate a diagram (all views) |
| `GET /api/arch-tutor/drill/<package>` | Drill into a specific package |
| `GET /api/arch-tutor/node/<id>` | Get details for a graph node |
| `GET /api/arch-tutor/packages` | List all scanned packages |

## License

MIT
