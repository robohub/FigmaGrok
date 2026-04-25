import { useCallback, useEffect, useRef } from 'react'
import { Transformer as KonvaTransformer } from 'react-konva'
import Konva from 'konva'
import { useSceneStore } from '../store/useSceneStore'
import { useGuidesStore } from '../store/useGuidesStore'
import { TransformCommand } from '../core/commands/TransformCommand'
import { TransformService } from '../core/transform/TransformService'
import { SmartGuidesService, nodeAABB, rotatedAABB } from '../core/transform/SmartGuides'
import type { TransformData } from '../core/commands/TransformCommand'
import type {
  RectSnapshot,
  EllipseSnapshot,
} from '../core/transform/TransformService'
import type { AABB } from '../core/transform/SmartGuides'

interface TransformerLayerProps {
  selectedIds: string[]
  shapeRefs: React.MutableRefObject<Map<string, Konva.Node>>
}

/** Snap-to angle list fed to Konva's built-in rotation snapper (every 5°). */
const ROTATION_SNAPS = Array.from({ length: 72 }, (_, i) => i * 5)

/** Box type mirroring Konva.Box — { x, y, width, height, rotation(rad) }. */
type KonvaBox = { x: number; y: number; width: number; height: number; rotation: number }

/**
 * Professional Konva Transformer with 8 handles + rotation.
 *
 * Responsibilities:
 *  1. Attach/detach to the set of selected Konva shapes whenever selectedIds changes.
 *  2. On `transformend`: read back the raw Konva state, bake scale into dimensions,
 *     reset scaleX/scaleY to 1, and dispatch a single TransformCommand for all
 *     transformed shapes. This is the zero-drift contract.
 *
 * Drag-to-move is handled per-shape in Renderer (onDragEnd → TransformCommand).
 */
export function TransformerLayer({
  selectedIds,
  shapeRefs,
}: TransformerLayerProps) {
  const trRef = useRef<Konva.Transformer>(null)

  // ── Shift key → aspect-ratio lock ─────────────────────────────────────────
  // Tracked with a ref (not state) so toggling never triggers a re-render.
  // We imperatively set `tr.keepRatio()` directly on the Konva node; Konva
  // re-reads that attr on every pointermove inside its own drag loop, so the
  // lock becomes active or inactive mid-drag without any React re-render.
  const shiftHeldRef = useRef(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift' && !shiftHeldRef.current) {
        shiftHeldRef.current = true
        trRef.current?.keepRatio(true)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        shiftHeldRef.current = false
        trRef.current?.keepRatio(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    // Also clear on blur so Shift never gets "stuck" when the window loses focus.
    const onBlur = () => {
      shiftHeldRef.current = false
      trRef.current?.keepRatio(false)
    }
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, []) // trRef is a stable ref — no deps needed

  // ── Attach transformer to selected Konva shapes ───────────────────────────
  useEffect(() => {
    const tr = trRef.current
    if (!tr) return

    const nodes = selectedIds
      .map((id) => shapeRefs.current.get(id))
      .filter((n): n is Konva.Node => n !== undefined)

    tr.nodes(nodes)
    tr.getLayer()?.batchDraw()
  }, [selectedIds, shapeRefs])

  // ── boundBoxFunc: edge-aware resize snap to nearest smart guide ──────────────
  //
  // Called by Konva on every handle-drag BEFORE the transform is applied.
  // We detect which edge is moving by comparing oldBox vs newBox, then snap
  // ONLY that edge — keeping the opposite (fixed) edge exactly in place.
  //
  //   Right handle moves  → snap right edge  → adjust width only
  //   Left handle moves   → snap left edge   → adjust x AND width
  //   Bottom handle moves → snap bottom edge → adjust height only
  //   Top handle moves    → snap top edge    → adjust y AND height
  //   Corner handles: both axes treated independently using the rules above.
  //
  // Rotation snap is handled by the native `rotationSnaps` prop; boundBoxFunc
  // is a no-op when only rotation changes (no width/height delta).
  const handleBoundBox = useCallback(
    (oldBox: KonvaBox, newBox: KonvaBox): KonvaBox => {
      const isResizing =
        Math.abs(newBox.width - oldBox.width) > 0.5 ||
        Math.abs(newBox.height - oldBox.height) > 0.5

      if (!isResizing) return newBox

      const { scene } = useSceneStore.getState()
      const selectedSet = new Set(selectedIds)

      // Collect reference edge / centre values from non-selected visible nodes.
      // Use rotated envelopes so snap targets align with actual visual edges.
      const refXs: number[] = []
      const refYs: number[] = []
      for (const n of Object.values(scene.nodes)) {
        if (selectedSet.has(n.id) || !n.visible) continue
        const env = nodeAABB(n)
        refXs.push(env.x, env.x + env.w / 2, env.x + env.w)
        refYs.push(env.y, env.y + env.h / 2, env.y + env.h)
      }

      if (refXs.length === 0) return newBox

      const result = { ...newBox }

      // Determine which edges moved (use 0.1 px epsilon to avoid float noise).
      const leftMoved = Math.abs(newBox.x - oldBox.x) > 0.1
      const rightEdgeMoved =
        Math.abs(newBox.x + newBox.width - (oldBox.x + oldBox.width)) > 0.1
      const topMoved = Math.abs(newBox.y - oldBox.y) > 0.1
      const bottomEdgeMoved =
        Math.abs(newBox.y + newBox.height - (oldBox.y + oldBox.height)) > 0.1

      // ── X axis ────────────────────────────────────────────────────────────
      if (rightEdgeMoved && !leftMoved) {
        // Right handle: snap right edge, keep left edge fixed → adjust width.
        const snap = SmartGuidesService.snapEdge(result.x + result.width, refXs)
        result.width = Math.max(result.width + snap, 1)
      } else if (leftMoved && !rightEdgeMoved) {
        // Left handle: snap left edge, keep right edge fixed → adjust x + width.
        const snap = SmartGuidesService.snapEdge(result.x, refXs)
        result.x += snap
        result.width = Math.max(result.width - snap, 1)
      }

      // ── Y axis ────────────────────────────────────────────────────────────
      if (bottomEdgeMoved && !topMoved) {
        // Bottom handle: snap bottom edge, keep top edge fixed → adjust height.
        const snap = SmartGuidesService.snapEdge(result.y + result.height, refYs)
        result.height = Math.max(result.height + snap, 1)
      } else if (topMoved && !bottomEdgeMoved) {
        // Top handle: snap top edge, keep bottom edge fixed → adjust y + height.
        const snap = SmartGuidesService.snapEdge(result.y, refYs)
        result.y += snap
        result.height = Math.max(result.height - snap, 1)
      }

      return result
    },
    [selectedIds],
  )

  // ── Transform (live): compute smart guides from the transformer bounding box ─
  const handleTransform = useCallback(() => {
    const tr = trRef.current
    if (!tr || selectedIds.length === 0) return

    const { scene } = useSceneStore.getState()
    const selectedSet = new Set(selectedIds)

    // Compute the live AABB as the union of each selected shape's current Konva state.
    // Reading per-shape is more accurate than getClientRect() when shapes are rotated.
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity

    for (const id of selectedIds) {
      const konvaNode = shapeRefs.current.get(id)
      const modelNode = scene.nodes[id]
      if (!konvaNode || !modelNode) continue

      // Compute the rotated envelope from live Konva values so guides track the
      // actual visual bounding box even during mid-rotation transforms.
      let aabb: AABB
      if (modelNode.type === 'ellipse' && konvaNode instanceof Konva.Ellipse) {
        const rx = konvaNode.radiusX() * konvaNode.scaleX()
        const ry = konvaNode.radiusY() * konvaNode.scaleY()
        const cx = konvaNode.x()
        const cy = konvaNode.y()
        // Ellipse rotates around its center — pivot = (cx, cy)
        aabb = rotatedAABB(cx - rx, cy - ry, rx * 2, ry * 2, konvaNode.rotation(), cx, cy)
      } else {
        const kx = konvaNode.x()
        const ky = konvaNode.y()
        const kw = konvaNode.width() * konvaNode.scaleX()
        const kh = konvaNode.height() * konvaNode.scaleY()
        // Rect rotates around its top-left corner — pivot = (kx, ky)
        aabb = rotatedAABB(kx, ky, kw, kh, konvaNode.rotation(), kx, ky)
      }

      if (aabb.x < minX) minX = aabb.x
      if (aabb.y < minY) minY = aabb.y
      if (aabb.x + aabb.w > maxX) maxX = aabb.x + aabb.w
      if (aabb.y + aabb.h > maxY) maxY = aabb.y + aabb.h
    }

    if (!isFinite(minX)) return

    const active: AABB = { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
    const others: AABB[] = []
    for (const n of Object.values(scene.nodes)) {
      if (!selectedSet.has(n.id) && n.visible) {
        others.push(nodeAABB(n))
      }
    }

    useGuidesStore.getState().setGuides(SmartGuidesService.compute(active, others))
  }, [selectedIds, shapeRefs])

  // ── Transform end: bake scale + dispatch command ──────────────────────────
  const handleTransformEnd = useCallback(() => {
    // Clear guides as soon as the user releases.
    useGuidesStore.getState().setGuides(null)

    const { scene, executeCommand } = useSceneStore.getState()
    const transforms: TransformData[] = []

    for (const id of selectedIds) {
      const konvaNode = shapeRefs.current.get(id)
      const node = scene.nodes[id]
      if (!konvaNode || !node) continue

      if (node.type === 'ellipse' && konvaNode instanceof Konva.Ellipse) {
        // ── Ellipse: center-origin, uses radiusX / radiusY ─────────────────
        const snap: EllipseSnapshot = {
          x: konvaNode.x(),
          y: konvaNode.y(),
          radiusX: konvaNode.radiusX(),
          radiusY: konvaNode.radiusY(),
          scaleX: konvaNode.scaleX(),
          scaleY: konvaNode.scaleY(),
          rotation: konvaNode.rotation(),
        }
        const baked = TransformService.ellipseTransformEnd(node, snap)
        // Bake scale into radii, reset scale to 1 — prevents drift on re-render.
        konvaNode.scaleX(1)
        konvaNode.scaleY(1)
        konvaNode.radiusX(baked.radiusX)
        konvaNode.radiusY(baked.radiusY)
        transforms.push(baked.data)
      } else {
        // ── Rect / Frame / everything else: top-left origin ─────────────────
        const snap: RectSnapshot = {
          x: konvaNode.x(),
          y: konvaNode.y(),
          width: konvaNode.width(),
          height: konvaNode.height(),
          scaleX: konvaNode.scaleX(),
          scaleY: konvaNode.scaleY(),
          rotation: konvaNode.rotation(),
        }
        const baked = TransformService.rectTransformEnd(node, snap)
        // Bake scale into width/height, reset scale to 1.
        konvaNode.scaleX(1)
        konvaNode.scaleY(1)
        konvaNode.width(baked.width)
        konvaNode.height(baked.height)
        transforms.push(baked.data)
      }
    }

    if (transforms.length > 0) {
      executeCommand(new TransformCommand(scene, transforms))
    }
  }, [selectedIds, shapeRefs])

  return (
    <KonvaTransformer
      ref={trRef}
      onTransform={handleTransform}
      onTransformEnd={handleTransformEnd}
      // Resize snap: constrain the box to the nearest smart guide within 6 px
      boundBoxFunc={handleBoundBox}
      // Rotation snap: Konva-native snapping to every 5° within 5° tolerance
      rotationSnaps={ROTATION_SNAPS}
      rotationSnapTolerance={5}
      // 8 handles
      enabledAnchors={[
        'top-left',
        'top-center',
        'top-right',
        'middle-right',
        'bottom-right',
        'bottom-center',
        'bottom-left',
        'middle-left',
      ]}
      rotateEnabled
      // Visual style
      anchorSize={8}
      anchorCornerRadius={2}
      anchorFill="#ffffff"
      anchorStroke="#0066ff"
      anchorStrokeWidth={1.5}
      borderStroke="#0066ff"
      borderStrokeWidth={1.5}
      borderDash={[]}
      // Initial value; Shift key listener above overrides this imperatively
      // via trRef.current.keepRatio(true/false) without React re-renders.
      keepRatio={false}
    />
  )
}
