import { useEffect } from 'react'
import { useSceneStore } from '../store/useSceneStore'
import { useToolStore } from '../store/useToolStore'
import { DeleteNodesCommand } from '../core/commands/DeleteNodesCommand'

/** Returns true when focus is inside a text-entry element — shortcuts should not fire. */
function isTyping(): boolean {
  const el = document.activeElement
  if (!el) return false
  const tag = el.tagName.toLowerCase()
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    (el as HTMLElement).isContentEditable
  )
}

/**
 * Registers global keyboard shortcuts for the canvas editor.
 * Must be mounted once at the app root (App.tsx).
 *
 * Shortcuts:
 *   V                    → Select tool
 *   R                    → Rectangle tool
 *   E                    → Ellipse tool
 *   Delete / Backspace   → Delete selected nodes (via DeleteNodesCommand)
 *   Escape               → Clear selection
 *   Cmd/Ctrl + Z         → Undo
 *   Cmd/Ctrl + Shift + Z → Redo
 */
export function useKeyboardShortcuts() {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (isTyping()) return

      const isMod = e.metaKey || e.ctrlKey

      // ── Undo / Redo (must check before single-key shortcuts) ──────────────
      if (isMod && e.key === 'z') {
        e.preventDefault()
        if (e.shiftKey) {
          useSceneStore.getState().redo()
        } else {
          useSceneStore.getState().undo()
        }
        return
      }

      // Block remaining shortcuts when any modifier is held.
      if (isMod) return

      switch (e.key) {
        case 'v':
        case 'V':
          useToolStore.getState().setTool('select')
          break

        case 'r':
        case 'R':
          useToolStore.getState().setTool('rectangle')
          break

        case 'e':
        case 'E':
          useToolStore.getState().setTool('ellipse')
          break

        case 'Delete':
        case 'Backspace': {
          const { selectedIds, scene, executeCommand, clearSelection } =
            useSceneStore.getState()
          if (selectedIds.length === 0) break
          const cmd = new DeleteNodesCommand(scene, selectedIds)
          executeCommand(cmd)
          clearSelection()
          break
        }

        case 'Escape':
          useSceneStore.getState().clearSelection()
          // Also return to select tool so the user isn't stuck in draw mode.
          useToolStore.getState().setTool('select')
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
}
