import { ICommand } from './Command'
import type { Node, Scene } from '../types'

interface DeletedEntry {
  node: Node
  /** Index in nodeOrder at the time of deletion — restored on undo. */
  orderIndex: number
}

export class DeleteNodesCommand implements ICommand {
  private deleted: DeletedEntry[]
  description = 'Delete nodes'

  constructor(scene: Scene, ids: string[]) {
    this.deleted = ids
      .map((id) => scene.nodes[id])
      .filter((n): n is Node => n !== undefined)
      .map((n) => ({
        node: { ...n } as Node,
        orderIndex: scene.nodeOrder.indexOf(n.id),
      }))
  }

  applyToScene(scene: Scene): void {
    for (const { node } of this.deleted) {
      delete scene.nodes[node.id]
      const idx = scene.nodeOrder.indexOf(node.id)
      if (idx !== -1) scene.nodeOrder.splice(idx, 1)
    }
  }

  applyUndoToScene(scene: Scene): void {
    // Restore in original order so indices remain stable across multiple deletes.
    const sorted = [...this.deleted].sort((a, b) => a.orderIndex - b.orderIndex)
    for (const { node, orderIndex } of sorted) {
      scene.nodes[node.id] = { ...node } as Node
      const clampedIdx = Math.min(orderIndex, scene.nodeOrder.length)
      scene.nodeOrder.splice(clampedIdx, 0, node.id)
    }
  }
}
