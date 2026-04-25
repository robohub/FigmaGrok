/**
 * useGuidesStore — minimal Zustand store for smart guide state.
 *
 * Decoupled from useSceneStore so guide updates (every mousemove during a
 * transform) never trigger scene subscribers. Only SmartGuidesLayer reads this.
 */
import { create } from 'zustand'
import type { GuideSet } from '../core/transform/SmartGuides'

interface GuidesState {
  guides: GuideSet | null
  setGuides: (guides: GuideSet | null) => void
}

export const useGuidesStore = create<GuidesState>((set) => ({
  guides: null,
  setGuides: (guides) => set({ guides }),
}))
