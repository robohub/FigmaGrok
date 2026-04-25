import { memo, useCallback } from 'react'
import { Rect, Ellipse } from 'react-konva'
import type Konva from 'konva'
import { shallow } from 'zustand/shallow'
import { useSceneStore } from '../store/useSceneStore'
import { useToolStore } from '../store/useToolStore'
import { useGuidesStore } from '../store/useGuidesStore'
import { TransformService } from '../core/transform/TransformService'
import { TransformCommand } from '../core/commands/TransformCommand'
import { SmartGuidesService, nodeAABB } from '../core/transform/SmartGuides'
import type { TransformData } from '../core/commands/TransformCommand'
import type { AABB } from '../core/transform/SmartGuides'

// ─── Drag state ───────────────────────────────────────────────────────────────

/**
 * Snapshot of a node's model position captured at dragstart.
 * Stored in the shared dragStateRef so every NodeShape can read it.
 */
interface NodeStart {
  x: number
  y: number
  width: number
  height: number
  rotation: number
  type: string
}

/**
 * Shared mutable drag state.
 *  - `leaderId`: the node the user actually grabbed
 *  - `starts`: model-space snapshots for every selected node at drag start
 *  - `snapX / snapY`: last snap correction computed by dragBoundFunc; kept
 *    here so followers can be moved by the same snapped delta in handleDragMove
 *
 * Exported so Canvas.tsx can type the ref it allocates.
 */
export interface DragState {
  leaderId: string
  starts: Map<string, NodeStart>
  snapX: number
  snapY: number
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface RendererProps {
  shapeRefs: React.MutableRefObject<Map<string, Konva.Node>>
  dragStateRef: React.MutableRefObject<DragState | null>
}

interface NodeShapeProps {
  nodeId: string
  shapeRefs: React.MutableRefObject<Map<string, Konva.Node>>
  dragStateRef: React.MutableRefObject<DragState | null>
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Konva position for a node start snapshot (center for ellipse, top-left for rect). */
function konvaPos(start: NodeStart, dx = 0, dy = 0) {
  if (start.type === 'ellipse') {
    return { x: start.x + start.width / 2 + dx, y: start.y + start.height / 2 + dy }
  }
  return { x: start.x + dx, y: start.y + dy }
}

/** Model-space delta between the leader's current Konva position and its start. */
function leaderDelta(target: Konva.Node, leaderStart: NodeStart) {
  if (leaderStart.type === 'ellipse') {
    return {
      dx: target.x() - (leaderStart.x + leaderStart.width / 2),
      dy: target.y() - (leaderStart.y + leaderStart.height / 2),
    }
  }
  return {
    dx: target.x() - leaderStart.x,
    dy: target.y() - leaderStart.y,
  }
}

// ─── NodeShape ────────────────────────────────────────────────────────────────

/**
 * Renders a single scene node as the appropriate Konva shape.
 *
 * React.memo + narrow store selectors ensure this component only re-renders
 * when its own node data changes — not on every scene mutation.
 */
const NodeShape = memo(function NodeShape({ nodeId, shapeRefs, dragStateRef }: NodeShapeProps) {
  const node = useSceneStore((s) => s.scene.nodes[nodeId])
  const tool = useToolStore((s) => s.tool)

  // ── Ref registration ──────────────────────────────────────────────────────
  // Callback ref: register/unregister this Konva shape in the shared map so
  // TransformerLayer can attach the Konva Transformer to selected shapes.
  const setRef = useCallback(
    (shape: Konva.Node | null) => {
      if (shape) {
        shapeRefs.current.set(nodeId, shape)
      } else {
        shapeRefs.current.delete(nodeId)
      }
    },
    [nodeId, shapeRefs],
  )

  // ── Interaction handlers ──────────────────────────────────────────────────

  // Click: select (or shift-click for multi-select).
  // cancelBubble prevents the Stage click from immediately clearing selection.
  const handleClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      e.cancelBubble = true
      const { selectNodes, toggleSelection } = useSceneStore.getState()
      if (e.evt.shiftKey) {
        toggleSelection(nodeId)
      } else {
        selectNodes([nodeId])
      }
    },
    [nodeId],
  )

  // DragStart: select this shape if it isn't already, then snapshot the model
  // positions of every selected node so dragMove/dragEnd can use the same delta.
  const handleDragStart = useCallback(() => {
    const { scene, selectedIds, selectNodes } = useSceneStore.getState()

    // Ensure the dragged node is selected.
    if (!selectedIds.includes(nodeId)) {
      selectNodes([nodeId])
    }

    // Snapshot model positions for the final selection (re-read after possible select).
    const ids = useSceneStore.getState().selectedIds
    const starts = new Map<string, NodeStart>()
    for (const id of ids) {
      const n = scene.nodes[id]
      if (n) {
        starts.set(id, { x: n.x, y: n.y, width: n.width, height: n.height, rotation: n.rotation, type: n.type })
      }
    }

    dragStateRef.current = { leaderId: nodeId, starts, snapX: 0, snapY: 0 }
  }, [nodeId, dragStateRef])

  // DragMove: while the leader is moving, imperatively reposition every follower
  // so the whole group translates as one unit — zero-delay visual update.
  // Also computes smart guides against non-selected nodes.
  const handleDragMove = useCallback(
    (e: Konva.KonvaEventObject<DragEvent>) => {
      const state = dragStateRef.current
      if (!state || state.leaderId !== nodeId) return

      const leaderStart = state.starts.get(nodeId)
      if (!leaderStart) return

      const { dx, dy } = leaderDelta(e.target, leaderStart)

      // Move followers imperatively.
      for (const [id, start] of state.starts) {
        if (id === nodeId) continue
        const konvaShape = shapeRefs.current.get(id)
        if (!konvaShape) continue
        const { x, y } = konvaPos(start, dx, dy)
        konvaShape.x(x)
        konvaShape.y(y)
      }

      // ── Smart guides ─────────────────────────────────────────────────────
      // Active AABB = union of rotated envelopes of all selected nodes at their
      // live (model + delta) positions. Rotation is translation-invariant so we
      // shift each start by (dx, dy) and recompute the rotated envelope.
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const [, start] of state.starts) {
        const env = nodeAABB({ x: start.x + dx, y: start.y + dy, width: start.width, height: start.height, rotation: start.rotation, type: start.type })
        if (env.x < minX) minX = env.x
        if (env.y < minY) minY = env.y
        if (env.x + env.w > maxX) maxX = env.x + env.w
        if (env.y + env.h > maxY) maxY = env.y + env.h
      }

      if (isFinite(minX)) {
        const active: AABB = { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
        const selectedSet = state.starts
        const { scene } = useSceneStore.getState()
        const others: AABB[] = []
        for (const n of Object.values(scene.nodes)) {
          if (!selectedSet.has(n.id) && n.visible) {
            others.push(nodeAABB(n))
          }
        }
        useGuidesStore.getState().setGuides(SmartGuidesService.compute(active, others))
      }
    },
    [nodeId, dragStateRef, shapeRefs],
  )

  // DragEnd: compute the group delta, build a TransformData for every selected
  // node, and commit a single TransformCommand. Followers have already been
  // moved imperatively in dragMove, so no visual jump occurs.
  const handleDragEnd = useCallback(
    (e: Konva.KonvaEventObject<DragEvent>) => {
      const state = dragStateRef.current

      // When the Konva Transformer is attached to multiple shapes it fires
      // dragend on every attached shape — not just the one the user grabbed.
      // If a follower fires first, e.target is the follower (not the leader),
      // so leaderDelta() computes the wrong dx/dy and all shapes jump.
      // Guard: only the designated leader is allowed to run the commit path.
      // Followers that fire before the leader simply return; the leader's own
      // dragend will handle everything. Followers that fire after the leader
      // (state === null) fall into the single-node fallback below, which is a
      // harmless no-op because the model was already updated by the leader.
      if (state && state.leaderId !== nodeId) return

      dragStateRef.current = null

      // Always clear smart guides when drag ends.
      useGuidesStore.getState().setGuides(null)

      const { scene, executeCommand } = useSceneStore.getState()

      // ── Single-node drag (no state): fall back to original behaviour ───────
      if (!state) {
        const n = scene.nodes[nodeId]
        if (!n) return
        const target = e.target
        const td =
          n.type === 'ellipse'
            ? TransformService.ellipseDragEnd(n, target.x(), target.y())
            : TransformService.rectDragEnd(n, target.x(), target.y())
        executeCommand(new TransformCommand(scene, [td]))
        return
      }

      // ── Group drag: apply the same delta to every selected node ───────────
      const leaderStart = state.starts.get(state.leaderId)
      if (!leaderStart) return

      const { dx, dy } = leaderDelta(e.target, leaderStart)

      const transforms: TransformData[] = []

      for (const [id, start] of state.starts) {
        const n = scene.nodes[id]
        if (!n) continue

        const td =
          n.type === 'ellipse'
            ? TransformService.ellipseDragEnd(
                n,
                start.x + start.width / 2 + dx,
                start.y + start.height / 2 + dy,
              )
            : TransformService.rectDragEnd(n, start.x + dx, start.y + dy)

        transforms.push(td)

        // Sync followers' Konva positions so the React re-render is a no-op visually.
        if (id !== state.leaderId) {
          const konvaShape = shapeRefs.current.get(id)
          if (konvaShape) {
            const { x, y } = konvaPos(start, dx, dy)
            konvaShape.x(x)
            konvaShape.y(y)
          }
        }
      }

      if (transforms.length > 0) {
        executeCommand(new TransformCommand(scene, transforms))
      }
    },
    [nodeId, dragStateRef, shapeRefs],
  )

  // ── Snap (dragBoundFunc) ─────────────────────────────────────────────────
  // Konva calls this for every mouse-move while the shape is being dragged,
  // BEFORE firing onDragMove. By returning a snapped position here the leader
  // Konva shape already sits at the snapped coordinate when handleDragMove and
  // handleDragEnd read e.target.x() / e.target.y() — so followers and the
  // TransformCommand both inherit the snap automatically.
  const dragBoundFunc = useCallback(
    (pos: { x: number; y: number }) => {
      const state = dragStateRef.current
      // Only the leader shape does snap computation.
      if (!state || state.leaderId !== nodeId) return pos

      const leaderStart = state.starts.get(nodeId)
      if (!leaderStart) return pos

      // Raw model-space delta: pos is the Konva origin (center for ellipse, top-left for rect).
      const rawDx =
        leaderStart.type === 'ellipse'
          ? pos.x - (leaderStart.x + leaderStart.width / 2)
          : pos.x - leaderStart.x
      const rawDy =
        leaderStart.type === 'ellipse'
          ? pos.y - (leaderStart.y + leaderStart.height / 2)
          : pos.y - leaderStart.y

      // Union of rotated envelopes at the raw (unsnapped) delta position.
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const [, start] of state.starts) {
        const env = nodeAABB({ x: start.x + rawDx, y: start.y + rawDy, width: start.width, height: start.height, rotation: start.rotation, type: start.type })
        if (env.x < minX) minX = env.x
        if (env.y < minY) minY = env.y
        if (env.x + env.w > maxX) maxX = env.x + env.w
        if (env.y + env.h > maxY) maxY = env.y + env.h
      }

      if (!isFinite(minX)) return pos

      const active: AABB = { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
      const { scene } = useSceneStore.getState()
      const others: AABB[] = []
      for (const n of Object.values(scene.nodes)) {
        if (!state.starts.has(n.id) && n.visible) {
          others.push(nodeAABB(n))
        }
      }

      const { snapX, snapY } = SmartGuidesService.computeSnapDelta(active, others)
      // Store so handleDragMove can use the same delta for guide display.
      state.snapX = snapX
      state.snapY = snapY

      return { x: pos.x + snapX, y: pos.y + snapY }
    },
    [nodeId, dragStateRef],
  )

  // ── Guard ─────────────────────────────────────────────────────────────────
  if (!node) return null

  const draggable = tool === 'select' && !node.locked

  // ── Render ────────────────────────────────────────────────────────────────
  switch (node.type) {
    case 'rectangle':
      return (
        <Rect
          ref={setRef}
          {...TransformService.nodeToRectProps(node)}
          fill={node.fill}
          stroke={node.stroke}
          strokeWidth={node.strokeWidth}
          cornerRadius={node.cornerRadius}
          opacity={node.opacity}
          visible={node.visible}
          draggable={draggable}
          dragBoundFunc={dragBoundFunc}
          onClick={handleClick}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
        />
      )

    case 'ellipse': {
      const ep = TransformService.nodeToEllipseProps(node)
      return (
        <Ellipse
          ref={setRef}
          x={ep.x}
          y={ep.y}
          radiusX={ep.radiusX}
          radiusY={ep.radiusY}
          rotation={ep.rotation}
          fill={node.fill}
          stroke={node.stroke}
          strokeWidth={node.strokeWidth}
          opacity={node.opacity}
          visible={node.visible}
          draggable={draggable}
          dragBoundFunc={dragBoundFunc}
          onClick={handleClick}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
        />
      )
    }

    default:
      return null
  }
})

// ─── Renderer ─────────────────────────────────────────────────────────────────

/**
 * Maps all scene nodes to NodeShape components.
 * Uses shallow comparison on node IDs to avoid re-renders on unrelated mutations.
 */
export function Renderer({ shapeRefs, dragStateRef }: RendererProps) {
  const nodeIds = useSceneStore((s) => s.scene.nodeOrder, shallow)

  return (
    <>
      {nodeIds.map((id) => (
        <NodeShape key={id} nodeId={id} shapeRefs={shapeRefs} dragStateRef={dragStateRef} />
      ))}
    </>
  )
}
