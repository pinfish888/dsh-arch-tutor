import { useState, useEffect, useRef, useCallback } from 'react'

interface FloatingWindowProps {
  title: string
  icon?: string
  defaultOpen?: boolean
  defaultWidth?: number
  defaultHeight?: number
  children?: React.ReactNode
  storageKey?: string
}

export function FloatingWindow({
  title,
  icon = '📚',
  defaultOpen = false,
  defaultWidth = 480,
  defaultHeight = 640,
  children,
  storageKey = 'arch-tutor-window',
}: FloatingWindowProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen)
  const [position, setPosition] = useState({ x: 80, y: 80 })
  const [size, setSize] = useState({ width: defaultWidth, height: defaultHeight })
  const [isMinimized, setIsMinimized] = useState(false)
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (parsed.position) setPosition(parsed.position)
        if (parsed.size) setSize(parsed.size)
      }
    } catch { /* ignore */ }
  }, [storageKey])

  const saveState = useCallback(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ position, size }))
    } catch { /* ignore */ }
  }, [position, size, storageKey])

  useEffect(() => {
    saveState()
  }, [saveState])

  const onMouseDownDrag = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: position.x,
      origY: position.y,
    }
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return
      setPosition({
        x: Math.max(0, dragRef.current.origX + ev.clientX - dragRef.current.startX),
        y: Math.max(0, dragRef.current.origY + ev.clientY - dragRef.current.startY),
      })
    }
    const onUp = () => {
      dragRef.current = null
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }, [position])

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        style={{
          position: 'fixed',
          right: '20px',
          bottom: '20px',
          width: '48px',
          height: '48px',
          borderRadius: '50%',
          border: 'none',
          background: '#3b82f6',
          color: '#fff',
          fontSize: '22px',
          cursor: 'pointer',
          boxShadow: '0 4px 14px rgba(59,130,246,0.4)',
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        title="打开 dsh 架构导师"
      >
        {icon}
      </button>
    )
  }

  return (
    <>
      <div
        style={{
          position: 'fixed',
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: `${size.width}px`,
          height: isMinimized ? '40px' : `${size.height}px`,
          background: 'var(--dsw-color-surface, #ffffff)',
          border: '1px solid var(--dsw-color-border, #cbd5e1)',
          borderRadius: '10px',
          boxShadow: '0 12px 40px rgba(0,0,0,0.18)',
          zIndex: 99998,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          transition: isMinimized ? 'height 0.2s ease' : 'none',
        }}
      >
        <div
          onMouseDown={onMouseDownDrag}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 12px',
            background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
            color: '#fff',
            cursor: 'move',
            userSelect: 'none',
            flexShrink: 0,
            height: '40px',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px' }}>
            <span>{icon}</span>
            <span>{title}</span>
          </div>
          <div style={{ display: 'flex', gap: '4px' }}>
            <WindowBtn onClick={() => setIsMinimized(!isMinimized)} label={isMinimized ? '□' : '—'} />
            <WindowBtn onClick={() => { setIsOpen(false); setIsMinimized(false) }} label="×" />
          </div>
        </div>
        {!isMinimized && (
          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {children}
          </div>
        )}
      </div>
    </>
  )
}

function WindowBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick() }}
      style={{
        background: 'rgba(255,255,255,0.2)',
        border: 'none',
        color: '#fff',
        width: '24px',
        height: '24px',
        borderRadius: '4px',
        cursor: 'pointer',
        fontSize: '14px',
        lineHeight: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {label}
    </button>
  )
}
