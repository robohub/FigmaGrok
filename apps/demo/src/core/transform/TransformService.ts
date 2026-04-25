/**
 * TransformService — pure coordinate math between the model (Node) and Konva.
 *
 * Rules:
 *  - No React, no Konva imports. This file belongs in core/.
 *  - All Konva state is captured as plain snapshot interfaces by the canvas layer.
 *  - Ellipse uses center-origin in Konva; model stores top-left. This file owns that conversion.
 */

import type { Node } from '../types'
import type { TransformData } from '../commands/TransformCommand'

// ─── Konva prop shapes ────────────────────────────────────────────────────────

/** Props spread onto a Konva Rect / Frame (top-left origin). */
export interface KonvaRectProps {
  x: number
  y: number
  width: number
  height: number
  rotation: number
}

/** Props spread onto a Konva Ellipse (center origin — Konva convention). */
export interface KonvaEllipseProps {
  x: number
  y: number
  radiusX: number
  radiusY: number
  rotation: number
}

// ─── Snapshots (read by canvas layer from Konva, passed here as plain data) ──

/** Values read from a Konva Rect/Frame after `transformend`. */
export interface RectSnapshot {
  x: number
  y: number
  width: number
  height: number
  scaleX: number
  scaleY: number
  rotation: number
}

/** Values read from a Konva Ellipse after `transformend`. */
export interface EllipseSnapshot {
  x: number
  y: number
  radiusX: number
  radiusY: number
  scaleX: number
  scaleY: number
  rotation: number
}

// ─── Baked results (include baked Konva dimensions + TransformData for model) ─

/**
 * Returned by `rectTransformEnd`.
 * `width` / `height` are the baked dimensions the caller must set on the
 * Konva shape after resetting scaleX / scaleY to 1.
 */
export interface RectBaked {
  data: TransformData
  width: number
  height: number
}

/**
 * Returned by `ellipseTransformEnd`.
 * `radiusX` / `radiusY` are the baked values the caller must set on the
 * Konva shape after resetting scaleX / scaleY to 1.
 */
export interface EllipseBaked {
  data: TransformData
  radiusX: number
  radiusY: number
}

// ─── Service ──────────────────────────────────────────────────────────────────

export class TransformService {
  /** Model node → props for a Konva Rect (top-left origin, no offset). */
  static nodeToRectProps(node: Node): KonvaRectProps {
    return {
      x: node.x,
      y: node.y,
      width: node.width,
      height: node.height,
      rotation: node.rotation,
    }
  }

  /** Model node → props for a Konva Ellipse (center origin). */
  static nodeToEllipseProps(node: Node): KonvaEllipseProps {
    return {
      x: node.x + node.width / 2,
      y: node.y + node.height / 2,
      radiusX: node.width / 2,
      radiusY: node.height / 2,
      rotation: node.rotation,
    }
  }

  /**
   * Compute baked rect dimensions + TransformData after a Konva `transformend`.
   *
   * The caller is responsible for resetting `scaleX(1)` / `scaleY(1)` on the
   * Konva shape and setting `width(baked.width)` / `height(baked.height)`.
   */
  static rectTransformEnd(node: Node, snap: RectSnapshot): RectBaked {
    const width = Math.max(snap.width * snap.scaleX, 1)
    const height = Math.max(snap.height * snap.scaleY, 1)
    return {
      width,
      height,
      data: {
        id: node.id,
        oldX: node.x,
        oldY: node.y,
        oldWidth: node.width,
        oldHeight: node.height,
        oldRotation: node.rotation,
        newX: snap.x,
        newY: snap.y,
        newWidth: width,
        newHeight: height,
        newRotation: snap.rotation,
      },
    }
  }

  /**
   * Compute baked radii + TransformData after a Konva Ellipse `transformend`.
   * Converts Konva center-origin → model top-left.
   *
   * The caller is responsible for resetting `scaleX(1)` / `scaleY(1)` and
   * setting `radiusX(baked.radiusX)` / `radiusY(baked.radiusY)`.
   */
  static ellipseTransformEnd(node: Node, snap: EllipseSnapshot): EllipseBaked {
    const radiusX = Math.max(snap.radiusX * snap.scaleX, 0.5)
    const radiusY = Math.max(snap.radiusY * snap.scaleY, 0.5)
    return {
      radiusX,
      radiusY,
      data: {
        id: node.id,
        oldX: node.x,
        oldY: node.y,
        oldWidth: node.width,
        oldHeight: node.height,
        oldRotation: node.rotation,
        newX: snap.x - radiusX,
        newY: snap.y - radiusY,
        newWidth: radiusX * 2,
        newHeight: radiusY * 2,
        newRotation: snap.rotation,
      },
    }
  }

  /** TransformData for a dragged Rect (position-only, dimensions unchanged). */
  static rectDragEnd(node: Node, newX: number, newY: number): TransformData {
    return {
      id: node.id,
      oldX: node.x,
      oldY: node.y,
      oldWidth: node.width,
      oldHeight: node.height,
      oldRotation: node.rotation,
      newX,
      newY,
      newWidth: node.width,
      newHeight: node.height,
      newRotation: node.rotation,
    }
  }

  /**
   * TransformData for a dragged Ellipse.
   * Konva reports the center position; model stores top-left.
   */
  static ellipseDragEnd(
    node: Node,
    centerX: number,
    centerY: number,
  ): TransformData {
    return {
      id: node.id,
      oldX: node.x,
      oldY: node.y,
      oldWidth: node.width,
      oldHeight: node.height,
      oldRotation: node.rotation,
      newX: centerX - node.width / 2,
      newY: centerY - node.height / 2,
      newWidth: node.width,
      newHeight: node.height,
      newRotation: node.rotation,
    }
  }
}
