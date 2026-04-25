/**
 * SmartGuidesService — pure alignment guide math.
 *
 * Computes pink guide lines and distance badges when an active AABB is close
 * to reference AABBs during any transform (drag / resize / rotate).
 *
 * No React, no Konva imports. All inputs / outputs are plain data.
 */

/** Axis-aligned bounding box in model / stage space. */
export interface AABB {
  x: number
  y: number
  w: number
  h: number
}

/** A single guide line to render. */
export interface GuideLine {
  /** 'v' = constant-x vertical line; 'h' = constant-y horizontal line. */
  orientation: 'h' | 'v'
  /** The fixed-axis pixel coordinate. */
  position: number
  /** Span start along the free axis (with OVERHANG px of breathing room). */
  from: number
  /** Span end along the free axis. */
  to: number
}

/** A pixel-distance label badge rendered between two adjacent shapes. */
export interface DistanceBadge {
  x: number
  y: number
  label: string
}

export interface GuideSet {
  lines: GuideLine[]
  badges: DistanceBadge[]
}

/** Shared empty set — avoids allocations when no transform is active. */
export const EMPTY_GUIDES: GuideSet = Object.freeze({ lines: [], badges: [] })

// ─── Constants ────────────────────────────────────────────────────────────────

/** Pixel threshold within which an alignment guide is emitted. */
const ALIGN_THRESHOLD = 6

/** Guide lines extend this many pixels beyond the union of both shapes. */
const OVERHANG = 10

// ─── Rotated envelope helpers ─────────────────────────────────────────────────

/** Minimal structural shape needed to compute a rotated bounding envelope. */
interface NodeLike {
  x: number
  y: number
  width: number
  height: number
  rotation: number
  type: string
}

/**
 * Axis-aligned bounding box of a rectangle after clockwise rotation.
 *
 * Rotates the four corners of the pre-rotation box around `(pivotX, pivotY)` and
 * returns the min/max envelope — the only part of the geometry that matters for
 * alignment guides and snap targets.
 *
 * Fast-path: returns the unrotated box unchanged when `deg === 0`.
 */
export function rotatedAABB(
  x: number,
  y: number,
  w: number,
  h: number,
  deg: number,
  pivotX: number,
  pivotY: number,
): AABB {
  if (deg === 0) return { x, y, w, h }
  const rad = (deg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const corners: [number, number][] = [
    [x - pivotX, y - pivotY],
    [x + w - pivotX, y - pivotY],
    [x + w - pivotX, y + h - pivotY],
    [x - pivotX, y + h - pivotY],
  ]
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const [cx, cy] of corners) {
    const rx = cx * cos - cy * sin + pivotX
    const ry = cx * sin + cy * cos + pivotY
    if (rx < minX) minX = rx
    if (rx > maxX) maxX = rx
    if (ry < minY) minY = ry
    if (ry > maxY) maxY = ry
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

/**
 * Returns the rotated axis-aligned bounding box (envelope) for a scene node.
 *
 * Konva pivot rules:
 *  - **Ellipse**: rotates around its visual center `(x + w/2, y + h/2)`.
 *  - **All other shapes** (Rect, Frame, Text, Image, Line): rotates around the
 *    top-left corner `(x, y)` — Konva's default when no `offsetX/offsetY` is set.
 *
 * When `rotation === 0` the raw model box is returned without any trig — O(1).
 */
export function nodeAABB(node: NodeLike): AABB {
  const { x, y, width: w, height: h, rotation: deg, type } = node
  if (deg === 0) return { x, y, w, h }
  if (type === 'ellipse') {
    return rotatedAABB(x, y, w, h, deg, x + w / 2, y + h / 2)
  }
  return rotatedAABB(x, y, w, h, deg, x, y)
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

interface Edges {
  left: number
  centerX: number
  right: number
  top: number
  centerY: number
  bottom: number
}

function getEdges(a: AABB): Edges {
  return {
    left: a.x,
    centerX: a.x + a.w / 2,
    right: a.x + a.w,
    top: a.y,
    centerY: a.y + a.h / 2,
    bottom: a.y + a.h,
  }
}

/** Drop duplicate lines at the same orientation + position (within 0.5 px). */
function deduplicateLines(lines: GuideLine[]): GuideLine[] {
  const seen = new Set<string>()
  return lines.filter((l) => {
    const key = `${l.orientation}:${Math.round(l.position * 2)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

// ─── Service ──────────────────────────────────────────────────────────────────

export class SmartGuidesService {
  /**
   * Snaps a single edge coordinate onto the nearest value in `refs`.
   *
   * Returns the delta to add to `edgeVal` so it aligns exactly with the closest
   * reference within `threshold`. Returns 0 when nothing is close enough.
   *
   * Used by `boundBoxFunc` in the Transformer to snap only the moving edge
   * (rather than translating the whole box).
   */
  static snapEdge(edgeVal: number, refs: number[], threshold = ALIGN_THRESHOLD): number {
    let bestDist = threshold + 1
    let bestSnap = 0
    for (const ref of refs) {
      const dist = Math.abs(edgeVal - ref)
      if (dist < bestDist) {
        bestDist = dist
        bestSnap = ref - edgeVal
      }
    }
    return bestDist <= threshold ? bestSnap : 0
  }

  /**
   * Returns the position correction to apply to the active AABB so that one of
   * its key edges / centres snaps exactly onto the closest matching reference
   * edge / centre. Returns `{snapX: 0, snapY: 0}` when nothing is within threshold.
   *
   * Intended to be called from drag handlers: add the returned values to the
   * leader shape's Konva x/y before committing the TransformCommand so the snap
   * is both visual and permanent.
   */
  static computeSnapDelta(
    active: AABB,
    others: AABB[],
    threshold = ALIGN_THRESHOLD,
  ): { snapX: number; snapY: number } {
    let bestX = 0
    let bestXDist = threshold + 1
    let bestY = 0
    let bestYDist = threshold + 1

    const ae = getEdges(active)
    const activeXs = [ae.left, ae.centerX, ae.right]
    const activeYs = [ae.top, ae.centerY, ae.bottom]

    for (const other of others) {
      const oe = getEdges(other)
      const otherXs = [oe.left, oe.centerX, oe.right]
      const otherYs = [oe.top, oe.centerY, oe.bottom]

      for (const ax of activeXs) {
        for (const ox of otherXs) {
          const dist = Math.abs(ax - ox)
          if (dist < bestXDist) {
            bestXDist = dist
            bestX = ox - ax
          }
        }
      }

      for (const ay of activeYs) {
        for (const oy of otherYs) {
          const dist = Math.abs(ay - oy)
          if (dist < bestYDist) {
            bestYDist = dist
            bestY = oy - ay
          }
        }
      }
    }

    return {
      snapX: bestXDist <= threshold ? bestX : 0,
      snapY: bestYDist <= threshold ? bestY : 0,
    }
  }

  /**
   * Compute alignment guide lines and distance badges.
   *
   * @param active    AABB of the shape(s) being transformed (union box for multi-select).
   * @param others    AABBs of static reference shapes (non-selected, visible).
   * @param threshold Pixel proximity for emitting a guide (default 6 px).
   */
  static compute(active: AABB, others: AABB[], threshold = ALIGN_THRESHOLD): GuideSet {
    if (others.length === 0) return EMPTY_GUIDES

    const lines: GuideLine[] = []
    const badges: DistanceBadge[] = []
    const ae = getEdges(active)

    const activeXs = [ae.left, ae.centerX, ae.right]
    const activeYs = [ae.top, ae.centerY, ae.bottom]

    for (const other of others) {
      const oe = getEdges(other)
      const otherXs = [oe.left, oe.centerX, oe.right]
      const otherYs = [oe.top, oe.centerY, oe.bottom]

      // ── Vertical alignment lines (x matches) ────────────────────────────
      for (const ax of activeXs) {
        for (const ox of otherXs) {
          if (Math.abs(ax - ox) <= threshold) {
            lines.push({
              orientation: 'v',
              position: ox,
              from: Math.min(active.y, other.y) - OVERHANG,
              to: Math.max(ae.bottom, oe.bottom) + OVERHANG,
            })
          }
        }
      }

      // ── Horizontal alignment lines (y matches) ───────────────────────────
      for (const ay of activeYs) {
        for (const oy of otherYs) {
          if (Math.abs(ay - oy) <= threshold) {
            lines.push({
              orientation: 'h',
              position: oy,
              from: Math.min(active.x, other.x) - OVERHANG,
              to: Math.max(ae.right, oe.right) + OVERHANG,
            })
          }
        }
      }

      // ── Horizontal gap badge (vertical overlap between the two shapes) ───
      {
        const overlapTop = Math.max(active.y, other.y)
        const overlapBot = Math.min(ae.bottom, oe.bottom)
        if (overlapTop < overlapBot) {
          // Gap runs between the closest pair of horizontal edges.
          const nearRight = Math.min(ae.right, oe.right)
          const farLeft = Math.max(ae.left, oe.left)
          const gap = farLeft - nearRight
          if (gap > 0) {
            badges.push({
              x: nearRight + gap / 2,
              y: (overlapTop + overlapBot) / 2,
              label: `${Math.round(gap)}`,
            })
          }
        }
      }

      // ── Vertical gap badge (horizontal overlap between the two shapes) ───
      {
        const overlapLeft = Math.max(active.x, other.x)
        const overlapRight = Math.min(ae.right, oe.right)
        if (overlapLeft < overlapRight) {
          const nearBot = Math.min(ae.bottom, oe.bottom)
          const farTop = Math.max(ae.top, oe.top)
          const gap = farTop - nearBot
          if (gap > 0) {
            badges.push({
              x: (overlapLeft + overlapRight) / 2,
              y: nearBot + gap / 2,
              label: `${Math.round(gap)}`,
            })
          }
        }
      }
    }

    return { lines: deduplicateLines(lines), badges }
  }
}
