// src/store/useSceneStore.ts
import { create } from 'zustand'
import { produce } from 'immer'
import { Scene, Node, NodeId, NodePatch } from '../core/types'
import { SceneGraph } from '../core/scene/Scene'
import { ICommand } from '../core/commands/Command'
import { UpdateNodeCommand } from '../core/commands/UpdateNodeCommand'
import { CreateNodeCommand } from '../core/commands/CreateNodeCommand'
import { ReorderNodeCommand } from '../core/commands/ReorderNodeCommand'

interface SceneState {
    scene: Scene
    /** Bumps on every command apply — forces canvas Renderer to reconcile after imperative drag. */
    sceneRevision: number
    selectedIds: NodeId[]
    history: ICommand[]
    historyIndex: number
    isDraggingShape: boolean

    /** Same object as `scene` — kept for call sites that expect a “graph” handle. */
    sceneGraph: Scene
    commandManager: {
        execute: (command: ICommand) => void
        sceneGraph: Scene
    }

    executeCommand: (command: ICommand) => void
    selectNodes: (ids: NodeId[]) => void
    toggleSelection: (id: NodeId) => void
    clearSelection: () => void
    createNode: (type: Node['type'], x?: number, y?: number) => void
    updateNode: (id: NodeId, props: NodePatch) => void
    setIsDraggingShape: (v: boolean) => void
    /** Move a node in the z-order. fromIndex / toIndex are nodeOrder indices (0 = bottom). */
    reorderNode: (fromIndex: number, toIndex: number) => void
    /** Live x/y during multi-select drag only — no history, no sceneRevision bump. */
    applyLiveDragPositions: (positions: Record<NodeId, { x: number; y: number }>) => void
    undo: () => void
    redo: () => void
}

export const useSceneStore = create<SceneState>((set, get) => {
    const initialSceneGraph = SceneGraph.createInitialScene()

    return {
        scene: initialSceneGraph,
        sceneRevision: 0,
        selectedIds: [],
        history: [],
        historyIndex: -1,
        isDraggingShape: false,

        // Batch 3 — exposed for Renderer drag-to-move + TransformCommand
        sceneGraph: initialSceneGraph,
        commandManager: {
            execute: (command: ICommand) => get().executeCommand(command),
            sceneGraph: initialSceneGraph,
        },

        executeCommand: (command) => {
            set(
                produce((state: SceneState) => {
                    command.applyToScene(state.scene)
                    state.sceneGraph = state.scene
                    state.sceneRevision += 1
                    state.history = state.history.slice(0, state.historyIndex + 1)
                    state.history.push(command)
                    state.historyIndex++
                })
            )
        },

        selectNodes: (ids) =>
            set(
                produce((state) => {
                    state.selectedIds = ids
                })
            ),

        toggleSelection: (id) =>
            set(
                produce((state) => {
                    const next = new Set(state.selectedIds)
                    if (next.has(id)) {
                        next.delete(id)
                    } else {
                        next.add(id)
                    }
                    state.selectedIds = Array.from(next)
                })
            ),

        clearSelection: () =>
            set(
                produce((state) => {
                    state.selectedIds = []
                })
            ),

        createNode: (type, x = 200, y = 200) => {
            const prevNextId = get().scene.nextId
            const { node, nextId } = SceneGraph.createDefaultNode(prevNextId, type, x, y)
            const command = new CreateNodeCommand(node, prevNextId, nextId)
            get().executeCommand(command)
        },

        updateNode: (id, props: NodePatch) => {
            const scene = get().scene
            const command = new UpdateNodeCommand(scene, id, props)
            get().executeCommand(command)
        },

        setIsDraggingShape: (v) => set({ isDraggingShape: v }),

        reorderNode: (fromIndex, toIndex) => {
            get().executeCommand(new ReorderNodeCommand(fromIndex, toIndex))
        },

        applyLiveDragPositions: (positions) =>
            set(
                produce((state: SceneState) => {
                    for (const [id, pos] of Object.entries(positions)) {
                        const n = state.scene.nodes[id]
                        if (n) {
                            n.x = pos.x
                            n.y = pos.y
                        }
                    }
                    state.sceneGraph = state.scene
                })
            ),

        undo: () =>
            set(
                produce((state: SceneState) => {
                    if (state.historyIndex < 0) return
                    const command = state.history[state.historyIndex]
                    if (!command) return
                    command.applyUndoToScene(state.scene)
                    state.sceneGraph = state.scene
                    state.sceneRevision += 1
                    state.historyIndex--
                    // Clear selection so stale ids don't linger after undo.
                    state.selectedIds = []
                })
            ),

        redo: () =>
            set(
                produce((state: SceneState) => {
                    if (state.historyIndex >= state.history.length - 1) return
                    state.historyIndex++
                    const command = state.history[state.historyIndex]
                    if (!command) return
                    command.applyToScene(state.scene)
                    state.sceneGraph = state.scene
                    state.sceneRevision += 1
                    state.selectedIds = []
                })
            ),
    }
})