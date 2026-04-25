import type { Scene } from '../types'

/**
 * All writes must go through `applyToScene` with the **Immer draft** of `state.scene`
 * from Zustand’s `set(produce(...))`. Mutating a closed-over `get().scene` throws after
 * the previous commit (frozen objects).
 */
export interface ICommand {
    applyToScene(scene: Scene): void
    applyUndoToScene(scene: Scene): void
    redo?(): void
    description: string
}
