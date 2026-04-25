import { Scene, Node, BaseNode } from '../types'

export class SceneGraph {
    static createInitialScene(): Scene {
        return {
            nodes: {},
            nodeOrder: [],
            rootId: 'root',
            nextId: 1,
        }
    }

    static generateId(currentNextId: number): { id: string; nextId: number } {
        const id = `node-${currentNextId}`
        return { id, nextId: currentNextId + 1 }
    }

    static createDefaultNode(currentNextId: number, type: Node['type'], x = 100, y = 100): { node: Node; nextId: number } {
        const { id, nextId } = this.generateId(currentNextId)

        const base: BaseNode = {
            id,
            type,
            name: `${type.charAt(0).toUpperCase() + type.slice(1)} ${id}`,
            x,
            y,
            width: type === 'ellipse' ? 200 : 300,
            height: type === 'ellipse' ? 200 : 200,
            rotation: 0,
            opacity: 1,
            visible: true,
            locked: false,
            parentId: null,
        }

        let node: Node
        if (type === 'rectangle') {
            node = { ...base, type: 'rectangle', fill: '#a78bfa', stroke: '#000000', strokeWidth: 2, cornerRadius: 8 } as const
        } else if (type === 'ellipse') {
            node = { ...base, type: 'ellipse', fill: '#f472b6', stroke: '#000000', strokeWidth: 2 } as const
        } else if (type === 'frame') {
            node = { ...base, type: 'frame', children: [], backgroundColor: '#ffffff', clipContent: true } as const
        } else {
            node = { ...base, type: 'text', content: 'New Text', fontSize: 24, fontFamily: 'Inter', fill: '#000000' } as const
        }

        return { node, nextId }
    }
}