import {
  Canvas,
  LeftPanel,
  RightPanel,
  useKeyboardShortcuts,
  useToolStore,
  useSceneStore,
} from '@yourname/canvas-react'
import { TopBar } from './app/components/TopBar'
import type { ToolType } from '@yourname/canvas-core'

function App() {
  useKeyboardShortcuts()

  const tool = useToolStore((s) => s.tool)
  const setTool = useToolStore((s) => s.setTool)
  const createNode = useSceneStore((s) => s.createNode)

  // Clicking a draw tool immediately places a shape at a sensible default
  // position and returns to Select — same feel as the classic Figma stamp.
  // The click-to-place workflow (crosshair on canvas) is still available too.
  const handleToolChange = (next: ToolType) => {
    if (next === 'rectangle' || next === 'ellipse') {
      createNode(next, 300, 200)
      setTool('select')
    } else {
      setTool(next)
    }
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-zinc-950">
      <TopBar currentTool={tool} onToolChange={handleToolChange} />
      <div className="flex flex-1 overflow-hidden">
        <LeftPanel />
        <div className="flex-1 relative bg-[#1a1a1a] flex items-center justify-center overflow-hidden">
          <Canvas />
        </div>
        <RightPanel />
      </div>
    </div>
  )
}

export default App
