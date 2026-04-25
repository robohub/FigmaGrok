import { memo, useCallback, useRef, useState } from 'react'
import { shallow } from 'zustand/shallow'
import {
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Square,
  Circle,
  Type,
  LayoutGrid,
  Image,
  Minus,
} from 'lucide-react'
import { useSceneStore } from '../../store/useSceneStore'
import type { NodeType } from '../../core/types'

// ─── Per-node type icon ────────────────────────────────────────────────────────

function NodeIcon({ type }: { type: NodeType }) {
  const cls = 'w-3.5 h-3.5 shrink-0'
  switch (type) {
    case 'rectangle': return <Square className={cls} />
    case 'ellipse':   return <Circle className={cls} />
    case 'text':      return <Type className={cls} />
    case 'frame':     return <LayoutGrid className={cls} />
    case 'image':     return <Image className={cls} />
    case 'line':      return <Minus className={cls} />
  }
}

// ─── Single layer row ─────────────────────────────────────────────────────────

interface LayerRowProps {
  nodeId: string
  /** Display position (0 = topmost in panel). */
  displayIndex: number
  totalCount: number
  isSelected: boolean
  isDragOver: boolean
  isDragging: boolean
  onSelect: (id: string, shift: boolean) => void
  onVisibilityToggle: (id: string) => void
  onLockToggle: (id: string) => void
  onDragStart: (displayIndex: number) => void
  onDragOver: (e: React.DragEvent, displayIndex: number) => void
  onDrop: (e: React.DragEvent, displayIndex: number) => void
  onDragEnd: () => void
}

const LayerRow = memo(function LayerRow({
  nodeId,
  displayIndex,
  isSelected,
  isDragOver,
  isDragging,
  onSelect,
  onVisibilityToggle,
  onLockToggle,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: LayerRowProps) {
  const node = useSceneStore((s) => s.scene.nodes[nodeId])
  if (!node) return null

  return (
    <div
      draggable
      onDragStart={() => onDragStart(displayIndex)}
      onDragOver={(e) => onDragOver(e, displayIndex)}
      onDrop={(e) => onDrop(e, displayIndex)}
      onDragEnd={onDragEnd}
      onClick={(e) => onSelect(nodeId, e.shiftKey)}
      className={[
        'group flex items-center gap-1.5 px-2 py-1.5 cursor-pointer select-none rounded-sm mx-1 transition-colors',
        isSelected
          ? 'bg-violet-600/30 text-white'
          : 'text-zinc-300 hover:bg-zinc-700/50',
        isDragging ? 'opacity-40' : '',
        isDragOver ? 'border-t-2 border-violet-400' : 'border-t-2 border-transparent',
      ].join(' ')}
    >
      {/* Visibility toggle */}
      <button
        onClick={(e) => { e.stopPropagation(); onVisibilityToggle(nodeId) }}
        className={[
          'shrink-0 transition-opacity',
          node.visible
            ? 'opacity-0 group-hover:opacity-60 hover:!opacity-100'
            : 'opacity-100 text-zinc-500',
        ].join(' ')}
        title={node.visible ? 'Hide layer' : 'Show layer'}
      >
        {node.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
      </button>

      {/* Lock toggle */}
      <button
        onClick={(e) => { e.stopPropagation(); onLockToggle(nodeId) }}
        className={[
          'shrink-0 transition-opacity',
          node.locked
            ? 'opacity-100 text-zinc-500'
            : 'opacity-0 group-hover:opacity-60 hover:!opacity-100',
        ].join(' ')}
        title={node.locked ? 'Unlock layer' : 'Lock layer'}
      >
        {node.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
      </button>

      {/* Type icon */}
      <span className="text-zinc-400 shrink-0">
        <NodeIcon type={node.type} />
      </span>

      {/* Name — truncated */}
      <span className="flex-1 text-xs truncate leading-none">
        {node.name}
      </span>
    </div>
  )
})

// ─── LeftPanel ────────────────────────────────────────────────────────────────

export function LeftPanel() {
  const nodeOrder   = useSceneStore((s) => s.scene.nodeOrder, shallow)
  const selectedIds = useSceneStore((s) => s.selectedIds, shallow)

  // Display order = reverse of nodeOrder (topmost z at the top of the list).
  // We derive the display array on each render; memo isn't needed for typical scene sizes.
  const displayOrder = [...nodeOrder].reverse()
  const totalCount   = displayOrder.length

  // ── Drag state (ref: no re-render needed mid-drag) ─────────────────────────
  const draggingDisplayIndexRef = useRef<number | null>(null)
  const [draggingDisplayIndex, setDraggingDisplayIndex] = useState<number | null>(null)
  const [dragOverDisplayIndex, setDragOverDisplayIndex] = useState<number | null>(null)

  const handleSelect = useCallback((id: string, shift: boolean) => {
    const { selectNodes: sel, toggleSelection: tog } = useSceneStore.getState()
    if (shift) tog(id)
    else sel([id])
  }, [])

  const handleVisibilityToggle = useCallback((id: string) => {
    const node = useSceneStore.getState().scene.nodes[id]
    if (!node) return
    useSceneStore.getState().updateNode(id, { visible: !node.visible })
  }, [])

  const handleLockToggle = useCallback((id: string) => {
    const node = useSceneStore.getState().scene.nodes[id]
    if (!node) return
    useSceneStore.getState().updateNode(id, { locked: !node.locked })
  }, [])

  const handleDragStart = useCallback((displayIndex: number) => {
    draggingDisplayIndexRef.current = displayIndex
    setDraggingDisplayIndex(displayIndex)
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent, displayIndex: number) => {
    e.preventDefault()
    setDragOverDisplayIndex(displayIndex)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent, targetDisplayIndex: number) => {
    e.preventDefault()
    const fromDisplay = draggingDisplayIndexRef.current
    if (fromDisplay === null || fromDisplay === targetDisplayIndex) return

    // Convert display indices (0 = top / highest-z) → nodeOrder indices (0 = bottom / lowest-z).
    const len = useSceneStore.getState().scene.nodeOrder.length
    const fromNodeOrder = len - 1 - fromDisplay
    const toNodeOrder   = len - 1 - targetDisplayIndex
    useSceneStore.getState().reorderNode(fromNodeOrder, toNodeOrder)

    draggingDisplayIndexRef.current = null
    setDraggingDisplayIndex(null)
    setDragOverDisplayIndex(null)
  }, [])

  const handleDragEnd = useCallback(() => {
    draggingDisplayIndexRef.current = null
    setDraggingDisplayIndex(null)
    setDragOverDisplayIndex(null)
  }, [])

  return (
    <div className="w-60 border-r border-zinc-800 bg-zinc-900 flex flex-col">
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-zinc-800 flex items-center justify-between">
        <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
          Layers
        </span>
        {totalCount > 0 && (
          <span className="text-xs text-zinc-500">{totalCount}</span>
        )}
      </div>

      {/* Layer list */}
      <div className="flex-1 overflow-y-auto py-1">
        {totalCount === 0 ? (
          <p className="px-3 pt-4 text-xs text-zinc-600 text-center">
            No layers yet.
            <br />
            Add a shape from the toolbar.
          </p>
        ) : (
          displayOrder.map((id, di) => (
            <LayerRow
              key={id}
              nodeId={id}
              displayIndex={di}
              totalCount={totalCount}
              isSelected={selectedIds.includes(id)}
              isDragging={draggingDisplayIndex === di}
              isDragOver={dragOverDisplayIndex === di && draggingDisplayIndex !== di}
              onSelect={handleSelect}
              onVisibilityToggle={handleVisibilityToggle}
              onLockToggle={handleLockToggle}
              onDragStart={handleDragStart}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
            />
          ))
        )}
      </div>
    </div>
  )
}
