import { create } from 'zustand'
import type { ToolType } from '@yourname/canvas-core'

interface ToolState {
  tool: ToolType
  setTool: (tool: ToolType) => void
}

export const useToolStore = create<ToolState>((set) => ({
  tool: 'select',
  setTool: (tool) => set({ tool }),
}))
