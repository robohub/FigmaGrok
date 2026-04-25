import { Move, Square, Circle } from 'lucide-react'

interface TopBarProps {
  currentTool: string
  onToolChange: (tool: any) => void
}

export function TopBar({ currentTool, onToolChange }: TopBarProps) {
  return (
    <div className="h-12 border-b border-zinc-800 bg-zinc-900 flex items-center px-4 gap-2">
      <div className="font-semibold text-xl tracking-tight flex items-center gap-2">
        <span className="text-violet-400">◼︎</span>
        Grok
      </div>

      <div className="flex-1" />

      {/* Tool buttons */}
      <div className="flex gap-1 bg-zinc-800 rounded-lg p-1">
        <button
          onClick={() => onToolChange('select')}
          className={`px-4 py-1.5 rounded-md flex items-center gap-2 text-sm ${currentTool === 'select' ? 'bg-zinc-700' : 'hover:bg-zinc-700'}`}
        >
          <Move className="w-4 h-4" />
          Select
        </button>
        <button
          onClick={() => onToolChange('rectangle')}
          className={`px-4 py-1.5 rounded-md flex items-center gap-2 text-sm ${currentTool === 'rectangle' ? 'bg-zinc-700' : 'hover:bg-zinc-700'}`}
        >
          <Square className="w-4 h-4" />
          Rect
        </button>
        <button
          onClick={() => onToolChange('ellipse')}
          className={`px-4 py-1.5 rounded-md flex items-center gap-2 text-sm ${currentTool === 'ellipse' ? 'bg-zinc-700' : 'hover:bg-zinc-700'}`}
        >
          <Circle className="w-4 h-4" />
          Ellipse
        </button>
      </div>

      <div className="flex-1" />
      <div className="text-xs text-zinc-400">⌘K for commands</div>
    </div>
  )
}