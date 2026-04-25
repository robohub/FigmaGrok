// src/core/tools/Tool.ts
export type ToolType =
    | 'select'
    | 'rectangle'
    | 'ellipse'
    | 'text'
    | 'hand'
    | 'zoom';

export interface Tool {
    type: ToolType;
    cursor: string;
    onPointerDown: (e: PointerEvent, sceneGraph: any, selectionStore: any) => void;
    onPointerMove: (e: PointerEvent) => void;
    onPointerUp: (e: PointerEvent) => void;
}