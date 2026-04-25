# @yourname/canvas-core

Pure TypeScript package for the Grok canvas **scene model**, **geometry**, **commands** (undo/redo), and **tool** types. It has no React, Konva, or DOM dependencies.

## Install

```bash
npm install @yourname/canvas-core
# or
pnpm add @yourname/canvas-core
```

## Use

Import types, the scene, commands, and utilities from the package entry point:

```ts
import { sceneFromSnapshot, type SceneState } from '@yourname/canvas-core'
```

`canvas-core` is the foundation for `@yourname/canvas-react`, which wires this model to React and Konva. For a full editor UI, use the React package; use `canvas-core` alone when you only need the model, command layer, or tests.

## Build (from the package directory)

```bash
pnpm install
pnpm run build
```

Output is written to `dist/`.

## License

MIT (see the repository root `LICENSE`).
