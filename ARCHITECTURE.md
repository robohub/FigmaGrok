# Architecture — Grok Editor

**Stack**: React 18 + Konva (scene graph + rendering) + Zustand + Immer + Tailwind + lucide-react

**Core principles**:
1. Command pattern for all mutations → perfect undo/redo + future collab
2. Pure core/ folder (scene, geometry, commands, tools) — no React, no Konva
3. Canvas layer only syncs the model to Konva shapes
4. Strict TypeScript + discriminated unions
5. Spatial indexing (quadtree coming in Phase 2)

**Folder structure** (will be filled progressively):
- src/core/     → pure logic
- src/store/    → Zustand stores
- src/canvas/   → Konva integration
- src/app/      → React UI shell