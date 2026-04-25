export type NodeType = 'frame' | 'rectangle' | 'ellipse' | 'text' | 'image' | 'line'

/** Stable identifier for scene nodes (same as BaseNode.id). */
export type NodeId = string

export interface BaseNode {
    id: NodeId
    type: NodeType
    name: string
    x: number
    y: number
    width: number
    height: number
    rotation: number
    opacity: number
    visible: boolean
    locked: boolean
    parentId: string | null
}

export interface FrameNode extends BaseNode {
    type: 'frame'
    children: string[]
    backgroundColor: string
    clipContent: boolean
}

export interface RectangleNode extends BaseNode {
    type: 'rectangle'
    fill: string
    stroke: string
    strokeWidth: number
    cornerRadius: number
}

export interface EllipseNode extends BaseNode {
    type: 'ellipse'
    fill: string
    stroke: string
    strokeWidth: number
}

export interface TextNode extends BaseNode {
    type: 'text'
    content: string
    fontSize: number
    fontFamily: string
    fill: string
}

export interface ImageNode extends BaseNode {
    type: 'image'
    src: string
}

export interface LineNode extends BaseNode {
    type: 'line'
    points: number[]
    stroke: string
    strokeWidth: number
}

export type Node = FrameNode | RectangleNode | EllipseNode | TextNode | ImageNode | LineNode

export type Scene = {
    nodes: Record<string, Node>
    /** Explicit z-order: index 0 = bottom layer (renders first), last index = top layer. */
    nodeOrder: string[]
    rootId: string
    nextId: number
}

/**
 * A type-safe patch object for UpdateNodeCommand.
 * Covers every updatable property across all node shapes without requiring
 * `any` or widening casts at call sites.
 */
export type NodePatch = Partial<Omit<BaseNode, 'id' | 'type'>> & {
    // RectangleNode / EllipseNode / TextNode
    fill?: string
    // RectangleNode / EllipseNode / LineNode
    stroke?: string
    strokeWidth?: number
    // RectangleNode only
    cornerRadius?: number
    // FrameNode only
    backgroundColor?: string
    clipContent?: boolean
    children?: string[]
    // TextNode only
    content?: string
    fontSize?: number
    fontFamily?: string
    // ImageNode only
    src?: string
    // LineNode only
    points?: number[]
}