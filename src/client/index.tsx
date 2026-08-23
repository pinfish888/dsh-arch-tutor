/**
 * dsh-arch-tutor client half.
 * Registers a floating window that provides interactive architecture diagrams.
 */

import type { Context } from '@deepseek-ai/cordis'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { FloatingWindow } from './FloatingWindow'
import { ArchTutorPanel } from './ArchTutorPanel'

const STYLE_ID = 'dsh-arch-tutor-styles'

const STYLES = `
@keyframes arch-tutor-spin {
  to { transform: rotate(360deg); }
}
.arch-tutor-panel .arch-tutor-diagram {
  width: 100%;
  display: flex;
  justify-content: center;
}
.arch-tutor-panel .arch-tutor-diagram svg {
  max-width: 100%;
  height: auto;
}
.arch-tutor-panel .arch-tutor-diagram .node {
  transition: opacity 0.15s ease;
}
.arch-tutor-panel .arch-tutor-diagram .node:hover {
  opacity: 0.8;
}
.arch-tutor-panel .arch-tutor-diagram .edgePath {
  stroke-width: 1.5px;
}
.arch-tutor-panel .arch-tutor-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 60px 20px;
  color: var(--dsw-color-text-secondary, #64748b);
  font-size: 13px;
}
.arch-tutor-panel .arch-tutor-error {
  padding: 24px;
  text-align: center;
  color: #ef4444;
}
.arch-tutor-panel .arch-tutor-error-title {
  font-weight: 600;
  margin-bottom: 8px;
}
.arch-tutor-panel .arch-tutor-error pre {
  font-size: 11px;
  white-space: pre-wrap;
  word-break: break-all;
  color: #991b1b;
  background: #fef2f2;
  padding: 8px;
  border-radius: 4px;
  margin-top: 8px;
}
.arch-tutor-panel select:focus,
.arch-tutor-panel button:focus {
  outline: 2px solid #3b82f6;
  outline-offset: 1px;
}
`

function injectStyles(): void {
  if (document.getElementById(STYLE_ID)) return
  const tag = document.createElement('style')
  tag.id = STYLE_ID
  tag.textContent = STYLES
  document.head.appendChild(tag)
}

function mountFloatingWindow(): () => void {
  const host = document.createElement('div')
  host.id = 'dsh-arch-tutor-root'
  document.body.appendChild(host)
  const root = createRoot(host)
  root.render(
    React.createElement(
      FloatingWindow,
      {
        title: 'dsh 架构导师',
        icon: '📚',
        defaultWidth: 720,
        defaultHeight: 760,
      },
      React.createElement(ArchTutorPanel),
    ),
  )
  return () => {
    root.unmount()
    host.remove()
  }
}

function apply(ctx: Context): void {
  injectStyles()

  ctx.effect(() => {
    const dispose = mountFloatingWindow()
    return () => {
      dispose()
      document.getElementById(STYLE_ID)?.remove()
    }
  }, 'arch-tutor: floating window')
}

module.exports = { apply, inject: [] }
