import { create } from 'zustand'
import type { ToolType } from '../core/tools/Tool'

interface ToolState {
  tool: ToolType
  setTool: (tool: ToolType) => void
}

export const useToolStore = create<ToolState>((set) => ({
  tool: 'select',
  setTool: (tool) => set({ tool }),
}))
