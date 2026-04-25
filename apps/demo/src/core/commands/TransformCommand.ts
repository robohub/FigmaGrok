import { ICommand } from './Command'
import { Node, Scene } from '../types'

export interface TransformData {
    id: string
    oldX: number
    oldY: number
    oldWidth: number
    oldHeight: number
    oldRotation: number
    newX: number
    newY: number
    newWidth: number
    newHeight: number
    newRotation: number
}

export class TransformCommand implements ICommand {
    private transforms: TransformData[]
    description: string

    constructor(_scene: Scene, transforms: TransformData[]) {
        this.transforms = transforms.map((t) => ({ ...t }))
        const n = this.transforms.length
        this.description = `Transform ${n} node${n > 1 ? 's' : ''}`
    }

    applyToScene(scene: Scene): void {
        for (const t of this.transforms) {
            const n = scene.nodes[t.id] as Node | undefined
            if (!n) continue
            n.x = t.newX
            n.y = t.newY
            n.width = Math.max(t.newWidth, 1)
            n.height = Math.max(t.newHeight, 1)
            n.rotation = t.newRotation % 360
        }
    }

    applyUndoToScene(scene: Scene): void {
        for (const t of this.transforms) {
            const n = scene.nodes[t.id] as Node | undefined
            if (!n) continue
            n.x = t.oldX
            n.y = t.oldY
            n.width = Math.max(t.oldWidth, 1)
            n.height = Math.max(t.oldHeight, 1)
            n.rotation = t.oldRotation % 360
        }
    }
}
