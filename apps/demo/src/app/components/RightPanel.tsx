import { useEffect, useRef, useState } from 'react'
import { useSceneStore } from '../../store/useSceneStore'
import type { Node, NodePatch } from '../../core/types'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number, decimals: number): string {
  return Number(n.toFixed(decimals)).toString()
}

function clamp(n: number, min?: number, max?: number): number {
  if (min !== undefined) n = Math.max(min, n)
  if (max !== undefined) n = Math.min(max, n)
  return n
}

// ─── NumInput ─────────────────────────────────────────────────────────────────

interface NumInputProps {
  label: string
  value: number
  min?: number
  max?: number
  decimals?: number
  onChange: (v: number) => void
}

function NumInput({ label, value, min, max, decimals = 0, onChange }: NumInputProps) {
  const [local, setLocal] = useState(() => fmt(value, decimals))
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setLocal(fmt(value, decimals))
  }, [value, decimals])

  const commit = () => {
    focused.current = false
    const n = parseFloat(local)
    if (!isNaN(n)) {
      const clamped = clamp(n, min, max)
      onChange(clamped)
      setLocal(fmt(clamped, decimals))
    } else {
      setLocal(fmt(value, decimals))
    }
  }

  return (
    <div className="flex flex-col gap-0.5">
      <label className="text-[10px] text-zinc-500 uppercase tracking-wider leading-none">
        {label}
      </label>
      <input
        className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-xs text-zinc-100
                   focus:outline-none focus:border-violet-500 focus:bg-zinc-750 transition-colors"
        value={local}
        onFocus={() => { focused.current = true }}
        onChange={e => setLocal(e.target.value)}
        onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') {
            commit()
            ;(e.target as HTMLInputElement).blur()
          }
          if (e.key === 'Escape') {
            setLocal(fmt(value, decimals))
            focused.current = false
            ;(e.target as HTMLInputElement).blur()
          }
        }}
      />
    </div>
  )
}

// ─── ColorInput ───────────────────────────────────────────────────────────────

interface ColorInputProps {
  value: string
  onChange: (v: string) => void
}

function ColorInput({ value, onChange }: ColorInputProps) {
  const [localHex, setLocalHex] = useState(value)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) setLocalHex(value)
  }, [value])

  const commitHex = (raw: string) => {
    focused.current = false
    const hex = raw.startsWith('#') ? raw : `#${raw}`
    if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
      const normalized = hex.toLowerCase()
      onChange(normalized)
      setLocalHex(normalized)
    } else {
      setLocalHex(value)
    }
  }

  return (
    <div className="flex gap-2 items-center">
      <label
        className="relative w-7 h-7 rounded cursor-pointer border border-zinc-600 shrink-0 overflow-hidden"
        title="Pick color"
      >
        <span className="absolute inset-0 rounded" style={{ background: value }} />
        <input
          type="color"
          className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
          value={value}
          onChange={e => onChange(e.target.value)}
        />
      </label>
      <input
        className="flex-1 bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-xs text-zinc-100
                   font-mono focus:outline-none focus:border-violet-500 transition-colors"
        value={localHex}
        maxLength={7}
        onFocus={() => { focused.current = true }}
        onChange={e => setLocalHex(e.target.value)}
        onBlur={() => commitHex(localHex)}
        onKeyDown={e => {
          if (e.key === 'Enter') commitHex(localHex)
          if (e.key === 'Escape') {
            setLocalHex(value)
            focused.current = false
            ;(e.target as HTMLInputElement).blur()
          }
        }}
      />
    </div>
  )
}

// ─── Section ──────────────────────────────────────────────────────────────────

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-[10px] text-zinc-600 uppercase tracking-widest font-medium">{label}</div>
      {children}
    </div>
  )
}

// ─── RightPanel ───────────────────────────────────────────────────────────────

export function RightPanel() {
  const scene = useSceneStore(s => s.scene)
  const selectedIds = useSceneStore(s => s.selectedIds)
  const updateNode = useSceneStore(s => s.updateNode)

  const firstId = selectedIds[0]
  const node: Node | undefined = firstId ? scene.nodes[firstId] : undefined
  const isMulti = selectedIds.length > 1

  if (!node) {
    return (
      <div className="w-64 border-l border-zinc-800 bg-zinc-900 flex flex-col shrink-0">
        <div className="px-4 py-3 border-b border-zinc-800 text-sm font-medium tracking-tight">
          Properties
        </div>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-xs text-zinc-600">No selection</p>
        </div>
      </div>
    )
  }

  const patch = (props: NodePatch) => updateNode(node.id, props)

  // Shape-specific property presence checks
  const hasFill = 'fill' in node
  const hasStroke = 'stroke' in node
  const hasStrokeWidth = 'strokeWidth' in node
  const hasCornerRadius = 'cornerRadius' in node

  const fill = hasFill ? (node as Node & { fill: string }).fill : undefined
  const stroke = hasStroke ? (node as Node & { stroke: string }).stroke : undefined
  const strokeWidth = hasStrokeWidth ? (node as Node & { strokeWidth: number }).strokeWidth : undefined
  const cornerRadius = hasCornerRadius ? (node as Node & { cornerRadius: number }).cornerRadius : undefined

  return (
    <div className="w-64 border-l border-zinc-800 bg-zinc-900 flex flex-col shrink-0 overflow-y-auto">
      {/* Header */}
      <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between shrink-0">
        <span className="text-sm font-medium tracking-tight">Properties</span>
        {isMulti && (
          <span className="text-[10px] text-zinc-500 bg-zinc-800 px-1.5 py-0.5 rounded">
            {selectedIds.length} selected
          </span>
        )}
      </div>

      <div className="flex-1 flex flex-col divide-y divide-zinc-800 text-sm">

        {/* Node identity */}
        <div className="px-4 py-3 flex items-center gap-2 min-w-0">
          <span className="text-[10px] bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded capitalize shrink-0">
            {node.type}
          </span>
          <span className="text-xs text-zinc-500 truncate">{node.name}</span>
        </div>

        {/* Transform */}
        <div className="px-4 py-3 space-y-3">
          <Section label="Transform">
            <div className="grid grid-cols-2 gap-2">
              <NumInput label="X" value={Math.round(node.x)} onChange={v => patch({ x: v })} />
              <NumInput label="Y" value={Math.round(node.y)} onChange={v => patch({ y: v })} />
              <NumInput label="W" value={Math.round(node.width)} min={1} onChange={v => patch({ width: v })} />
              <NumInput label="H" value={Math.round(node.height)} min={1} onChange={v => patch({ height: v })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <NumInput
                label="Rotation °"
                value={node.rotation}
                decimals={1}
                onChange={v => patch({ rotation: v })}
              />
              <NumInput
                label="Opacity %"
                value={Math.round(node.opacity * 100)}
                min={0}
                max={100}
                onChange={v => patch({ opacity: v / 100 })}
              />
            </div>
          </Section>
        </div>

        {/* Fill */}
        {hasFill && fill !== undefined && (
          <div className="px-4 py-3">
            <Section label="Fill">
              <ColorInput value={fill} onChange={v => patch({ fill: v })} />
            </Section>
          </div>
        )}

        {/* Stroke */}
        {hasStroke && stroke !== undefined && strokeWidth !== undefined && (
          <div className="px-4 py-3 space-y-2">
            <Section label="Stroke">
              <ColorInput value={stroke} onChange={v => patch({ stroke: v })} />
              <NumInput
                label="Width"
                value={strokeWidth}
                min={0}
                decimals={0}
                onChange={v => patch({ strokeWidth: v })}
              />
            </Section>
          </div>
        )}

        {/* Corner Radius (rectangles only) */}
        {hasCornerRadius && cornerRadius !== undefined && (
          <div className="px-4 py-3">
            <Section label="Appearance">
              <NumInput
                label="Corner Radius"
                value={cornerRadius}
                min={0}
                decimals={0}
                onChange={v => patch({ cornerRadius: v })}
              />
            </Section>
          </div>
        )}

      </div>
    </div>
  )
}
