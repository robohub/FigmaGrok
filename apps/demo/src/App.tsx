import { Canvas } from './canvas'
import { TopBar } from './app/components/TopBar'
import { LeftPanel } from './app/components/LeftPanel'
import { RightPanel } from './app/components/RightPanel'
import { useToolStore } from './store/useToolStore'
import { useSceneStore } from './store/useSceneStore'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import type { ToolType } from './core/tools/Tool'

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
