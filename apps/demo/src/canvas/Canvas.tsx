import { useCallback, useEffect, useRef, useState } from 'react'
import { Stage, Layer, Rect } from 'react-konva'
import type Konva from 'konva'
import { Renderer } from './Renderer'
import type { DragState } from './Renderer'
import { TransformerLayer } from './Transformer'
import { SmartGuidesLayer } from './SmartGuidesLayer'
import { useSceneStore } from '../store/useSceneStore'
import { useToolStore } from '../store/useToolStore'

/** Axis-aligned rect in stage (model) space — used for the rubber-band overlay. */
interface MarqueeRect {
  x: number
  y: number
  w: number
  h: number
}

/** Drag must exceed this pixel threshold before marquee activates. */
const MARQUEE_THRESHOLD = 3

export function Canvas() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 800, height: 600 })

  /**
   * Shared ref-map: nodeId → Konva shape instance.
   * Renderer registers shapes here on mount/unmount.
   * TransformerLayer reads from it to attach the Konva Transformer.
   */
  const shapeRefs = useRef<Map<string, Konva.Node>>(new Map())

  /**
   * Shared drag state: set by the drag-leader NodeShape on dragstart,
   * read by dragMove/dragEnd to synchronise follower positions.
   * Null when no drag is in progress.
   */
  const dragStateRef = useRef<DragState | null>(null)

  // ── Marquee refs (all plain refs to avoid stale-closure issues on hot paths) ─
  /** Stage coord where the rubber-band started. */
  const marqueeStartRef = useRef<{ x: number; y: number } | null>(null)
  /** Latest stage coord as the user drags. */
  const marqueeEndRef = useRef<{ x: number; y: number } | null>(null)
  /** True once the drag exceeds MARQUEE_THRESHOLD — distinguishes drag from click. */
  const marqueeActiveRef = useRef(false)
  /**
   * Set to true in mouseup after a successful marquee so that the onClick
   * that Konva fires immediately afterwards skips the clearSelection path.
   */
  const marqueeDoneRef = useRef(false)

  /** Drives the rubber-band visual only. Updated on every mousemove. */
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null)

  const selectedIds = useSceneStore((s) => s.selectedIds)
  const clearSelection = useSceneStore((s) => s.clearSelection)
  const createNode = useSceneStore((s) => s.createNode)
  const tool = useToolStore((s) => s.tool)
  const setTool = useToolStore((s) => s.setTool)

  // Measure the container via ResizeObserver so Stage fills its parent.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      if (entry) {
        const { width, height } = entry.contentRect
        setSize({ width, height })
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // ── Marquee: begin on bare-stage mousedown ────────────────────────────────
  const handleStageMouseDown = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      const stage = e.target.getStage()
      // Only start marquee when clicking directly on the empty canvas background.
      if (!stage || e.target !== stage) return
      if (tool !== 'select') return

      const pos = stage.getPointerPosition()
      if (!pos) return

      marqueeStartRef.current = { x: pos.x, y: pos.y }
      marqueeEndRef.current = { x: pos.x, y: pos.y }
      marqueeActiveRef.current = false
      marqueeDoneRef.current = false
    },
    [tool],
  )

  // ── Marquee: draw rubber band ─────────────────────────────────────────────
  const handleStageMouseMove = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (!marqueeStartRef.current) return

      const stage = e.target.getStage()
      if (!stage) return
      const pos = stage.getPointerPosition()
      if (!pos) return

      const dx = pos.x - marqueeStartRef.current.x
      const dy = pos.y - marqueeStartRef.current.y

      // Activate only after threshold to avoid jitter on plain clicks.
      if (
        !marqueeActiveRef.current &&
        Math.abs(dx) < MARQUEE_THRESHOLD &&
        Math.abs(dy) < MARQUEE_THRESHOLD
      ) {
        return
      }

      marqueeActiveRef.current = true
      marqueeEndRef.current = { x: pos.x, y: pos.y }

      setMarqueeRect({
        x: Math.min(pos.x, marqueeStartRef.current.x),
        y: Math.min(pos.y, marqueeStartRef.current.y),
        w: Math.abs(dx),
        h: Math.abs(dy),
      })
    },
    [],
  )

  // ── Marquee: commit selection on mouseup ─────────────────────────────────
  const handleStageMouseUp = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (!marqueeStartRef.current) return

      const wasActive = marqueeActiveRef.current
      const start = marqueeStartRef.current
      const end = marqueeEndRef.current ?? start

      // Reset all marquee refs and clear the visual.
      marqueeStartRef.current = null
      marqueeEndRef.current = null
      marqueeActiveRef.current = false
      setMarqueeRect(null)

      if (!wasActive) return

      // Tell the upcoming onClick to skip clearSelection.
      marqueeDoneRef.current = true

      const rect = {
        x: Math.min(start.x, end.x),
        y: Math.min(start.y, end.y),
        w: Math.abs(end.x - start.x),
        h: Math.abs(end.y - start.y),
      }

      if (rect.w < 2 || rect.h < 2) return

      // Hit-test: nodes whose AABB is completely inside the marquee rect.
      // Model space === stage space (no pan/zoom yet).
      const { scene, selectedIds: currentIds, selectNodes } = useSceneStore.getState()

      const matched: string[] = []
      for (const node of Object.values(scene.nodes)) {
        if (!node.visible) continue

        const insideX = node.x >= rect.x && node.x + node.width <= rect.x + rect.w
        const insideY = node.y >= rect.y && node.y + node.height <= rect.y + rect.h

        if (insideX && insideY) matched.push(node.id)
      }

      if (e.evt.shiftKey) {
        // Additive: merge with current selection.
        selectNodes(Array.from(new Set([...currentIds, ...matched])))
      } else {
        selectNodes(matched)
      }
    },
    [],
  )

  // ── Stage click ───────────────────────────────────────────────────────────
  const handleStageClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      // Swallow the click that Konva fires right after a completed marquee drag.
      if (marqueeDoneRef.current) {
        marqueeDoneRef.current = false
        return
      }

      const stage = e.target.getStage()
      // Only act when the stage canvas itself is clicked (not a shape).
      if (!stage || e.target !== stage) return

      if (tool === 'select') {
        clearSelection()
        return
      }

      if (tool === 'rectangle' || tool === 'ellipse') {
        const pos = stage.getPointerPosition()
        if (pos) {
          // Place shape centered on the click point (default size 200×150).
          createNode(tool, pos.x - 100, pos.y - 75)
        }
        setTool('select')
      }
    },
    [tool, clearSelection, createNode, setTool],
  )

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
      style={{ cursor: tool !== 'select' ? 'crosshair' : 'default' }}
    >
      <Stage
        width={size.width}
        height={size.height}
        onMouseDown={handleStageMouseDown}
        onMouseMove={handleStageMouseMove}
        onMouseUp={handleStageMouseUp}
        onClick={handleStageClick}
      >
        {/*
         * Single layer for both shapes and the Transformer so the Transformer
         * coordinate system matches the shapes it is attached to.
         */}
        <Layer>
          <Renderer shapeRefs={shapeRefs} dragStateRef={dragStateRef} />
          <TransformerLayer selectedIds={selectedIds} shapeRefs={shapeRefs} />
        </Layer>

        {/* Smart guides — non-listening, renders on top of shapes, below marquee. */}
        <SmartGuidesLayer />

        {/* Marquee rubber-band overlay — listening=false so it never blocks shape events. */}
        <Layer listening={false}>
          {marqueeRect && (
            <Rect
              x={marqueeRect.x}
              y={marqueeRect.y}
              width={marqueeRect.w}
              height={marqueeRect.h}
              fill="rgba(0, 102, 255, 0.06)"
              stroke="#0066ff"
              strokeWidth={1}
              dash={[4, 3]}
            />
          )}
        </Layer>
      </Stage>
    </div>
  )
}
