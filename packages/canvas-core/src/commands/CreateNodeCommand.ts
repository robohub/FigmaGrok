import { ICommand } from './Command'
import { Node, Scene } from '../types'

export class CreateNodeCommand implements ICommand {
    private node: Node
    /** nextId value BEFORE this node was created — restored on undo. */
    private prevNextId: number
    /** nextId value AFTER this node was created — restored on redo. */
    private nextNextId: number
    description: string

    constructor(node: Node, prevNextId: number, nextNextId: number) {
        this.node = { ...node }
        this.prevNextId = prevNextId
        this.nextNextId = nextNextId
        this.description = `Create ${node.type}`
    }

    applyToScene(scene: Scene): void {
        scene.nodes[this.node.id] = { ...this.node } as Node
        if (!scene.nodeOrder.includes(this.node.id)) {
            scene.nodeOrder.push(this.node.id)
        }
        scene.nextId = this.nextNextId
    }

    applyUndoToScene(scene: Scene): void {
        delete scene.nodes[this.node.id]
        const idx = scene.nodeOrder.indexOf(this.node.id)
        if (idx !== -1) scene.nodeOrder.splice(idx, 1)
        scene.nextId = this.prevNextId
    }
}
