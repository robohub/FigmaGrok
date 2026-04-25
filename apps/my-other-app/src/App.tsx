import { Circle, Move, Square } from 'lucide-react'
import {
  Canvas,
  LeftPanel,
  RightPanel,
  useKeyboardShortcuts,
  useSceneStore,
  useToolStore,
} from '@yourname/canvas-react'
import type { ToolType } from '@yourname/canvas-core'

function MiniToolbar() {
  const tool = useToolStore((s) => s.tool)
  const setTool = useToolStore((s) => s.setTool)
  const createNode = useSceneStore((s) => s.createNode)

  const onToolChange = (next: ToolType) => {
    if (next === 'rectangle' || next === 'ellipse') {
      createNode(next, 300, 200)
      setTool('select')
    } else {
      setTool(next)
    }
  }

  return (
    <div className="h-12 shrink-0 border-b border-zinc-800 bg-zinc-900 flex items-center px-4 gap-2">
      <div className="font-semibold text-sm tracking-tight text-zinc-200">Grok example</div>
      <div className="flex-1" />
      <div className="flex gap-1 bg-zinc-800 rounded-lg p-1">
        <button
          type="button"
          onClick={() => onToolChange('select')}
          className={`px-3 py-1.5 rounded-md flex items-center gap-2 text-sm ${
            tool === 'select' ? 'bg-zinc-700 text-white' : 'text-zinc-200 hover:bg-zinc-700'
          }`}
        >
          <Move className="w-4 h-4" />
          Select
        </button>
        <button
          type="button"
          onClick={() => onToolChange('rectangle')}
          className={`px-3 py-1.5 rounded-md flex items-center gap-2 text-sm ${
            tool === 'rectangle' ? 'bg-zinc-700 text-white' : 'text-zinc-200 hover:bg-zinc-700'
          }`}
        >
          <Square className="w-4 h-4" />
          Rect
        </button>
        <button
          type="button"
          onClick={() => onToolChange('ellipse')}
          className={`px-3 py-1.5 rounded-md flex items-center gap-2 text-sm ${
            tool === 'ellipse' ? 'bg-zinc-700 text-white' : 'text-zinc-200 hover:bg-zinc-700'
          }`}
        >
          <Circle className="w-4 h-4" />
          Ellipse
        </button>
      </div>
    </div>
  )
}

export default function App() {
  useKeyboardShortcuts()

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-zinc-950">
      <MiniToolbar />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <LeftPanel />
        <div className="flex-1 min-w-0 relative bg-[#1a1a1a] flex items-center justify-center overflow-hidden">
          <Canvas />
        </div>
        <RightPanel />
      </div>
    </div>
  )
}
