import { ICommand } from './Command'
import { Node, NodePatch, Scene } from '../types'

export class UpdateNodeCommand implements ICommand {
    private nodeId: string
    private oldNode: Node
    private newProps: NodePatch
    description: string

    constructor(scene: Scene, nodeId: string, newProps: NodePatch) {
        const current = scene.nodes[nodeId]
        if (!current) {
            throw new Error(`Node with id ${nodeId} not found`)
        }

        this.nodeId = nodeId
        this.oldNode = { ...current } as Node
        this.newProps = newProps
        this.description = `Update ${current.type}`
    }

    applyToScene(scene: Scene): void {
        const n = scene.nodes[this.nodeId] as Node | undefined
        if (!n) return
        Object.assign(n, this.newProps)
    }

    applyUndoToScene(scene: Scene): void {
        scene.nodes[this.nodeId] = { ...this.oldNode } as Node
    }
}
