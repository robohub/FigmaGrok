import { ICommand } from './Command'
import type { Scene } from '../types'

/** Move an element inside scene.nodeOrder without touching node data. */
function moveInPlace(arr: string[], from: number, to: number): void {
  if (from === to) return
  const item = arr.splice(from, 1)[0]
  if (item === undefined) return
  arr.splice(to, 0, item)
}

/**
 * Reorders a layer by moving its entry in scene.nodeOrder.
 * fromIndex / toIndex are indices into scene.nodeOrder (0 = bottom layer).
 */
export class ReorderNodeCommand implements ICommand {
  description = 'Reorder layer'

  constructor(
    private readonly fromIndex: number,
    private readonly toIndex: number,
  ) {}

  applyToScene(scene: Scene): void {
    moveInPlace(scene.nodeOrder, this.fromIndex, this.toIndex)
  }

  applyUndoToScene(scene: Scene): void {
    moveInPlace(scene.nodeOrder, this.toIndex, this.fromIndex)
  }
}
