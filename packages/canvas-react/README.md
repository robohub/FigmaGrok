# @yourname/canvas-react

React + Konva shell for the Grok editor, built on `@yourname/canvas-core`. It provides `Canvas`, layer and property panels, Zustand stores, and keyboard shortcuts.

## Install

Install this package and its **peer dependencies** in your app:

```bash
npm install @yourname/canvas-react @yourname/canvas-core konva react-konva react react-dom zustand immer
# or
pnpm add @yourname/canvas-react @yourname/canvas-core konva react-konva react react-dom zustand immer
```

> **Tailwind CSS**: The bundled panels use Tailwind utility classes. Add Tailwind to your app and include the library sources (or the published `dist` files) in your Tailwind `content` paths so class names are not purged. See the `apps/my-other-app` example in this repository.

## Minimal usage

```tsx
import {
  Canvas,
  LeftPanel,
  RightPanel,
  useKeyboardShortcuts,
  useSceneStore,
  useToolStore,
} from '@yourname/canvas-react'

function App() {
  useKeyboardShortcuts()
  const setTool = useToolStore((s) => s.setTool)
  const createNode = useSceneStore((s) => s.createNode)

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-zinc-950">
      <div className="h-12 border-b border-zinc-800 flex items-center px-4">
        <button
          type="button"
          onClick={() => {
            createNode('rectangle', 300, 200)
            setTool('select')
          }}
        >
          Add rect
        </button>
        {/* more tools, etc. */}
      </div>
      <div className="flex flex-1 min-h-0">
        <LeftPanel />
        <div className="flex-1 min-w-0 relative">
          <Canvas />
        </div>
        <RightPanel />
      </div>
    </div>
  )
}
```

`useKeyboardShortcuts` registers editor shortcuts (undo/redo, delete, tool keys, etc.). `useSceneStore` / `useToolStore` expose the scene and active tool; see the package’s `src/index.ts` for additional exports (e.g. `useGuidesStore`).

## Build (from the package directory)

```bash
pnpm install
pnpm run build
```

Output is written to `dist/`.

## License

MIT (see the repository root `LICENSE`).
