/**
 * SmartGuidesLayer — renders pink alignment lines and distance badges.
 *
 * Lives in its own non-listening Konva Layer so it never interferes with
 * mouse events on the shapes layer. It subscribes directly to useGuidesStore
 * so only this component re-renders on every guide update.
 */
import { Layer, Line, Rect, Text, Group } from 'react-konva'
import { useGuidesStore } from '../store/useGuidesStore'

// ─── Visual constants ─────────────────────────────────────────────────────────

const GUIDE_COLOR = '#FF2D78'
const BADGE_BG = '#FF2D78'
const BADGE_FG = '#ffffff'
const FONT_SIZE = 10
/** Approx width of one monospace character at FONT_SIZE. */
const CHAR_W = 6.5
const PAD = 3

// ─── Component ────────────────────────────────────────────────────────────────

export function SmartGuidesLayer() {
  const guides = useGuidesStore((s) => s.guides)

  if (!guides || (guides.lines.length === 0 && guides.badges.length === 0)) {
    return null
  }

  return (
    <Layer listening={false}>
      {/* Pink dashed alignment lines */}
      {guides.lines.map((line, i) => {
        const points =
          line.orientation === 'v'
            ? [line.position, line.from, line.position, line.to]
            : [line.from, line.position, line.to, line.position]

        return (
          <Line
            key={`guide-line-${i}`}
            points={points}
            stroke={GUIDE_COLOR}
            strokeWidth={1}
            dash={[4, 3]}
            perfectDrawEnabled={false}
          />
        )
      })}

      {/* Distance badges (pink pill with white text) */}
      {guides.badges.map((badge, i) => {
        const textW = Math.ceil(badge.label.length * CHAR_W) + PAD * 2
        const textH = FONT_SIZE + PAD * 2

        return (
          <Group
            key={`guide-badge-${i}`}
            x={Math.round(badge.x - textW / 2)}
            y={Math.round(badge.y - textH / 2)}
          >
            <Rect
              width={textW}
              height={textH}
              fill={BADGE_BG}
              cornerRadius={3}
              perfectDrawEnabled={false}
            />
            <Text
              x={PAD}
              y={PAD}
              text={badge.label}
              fontSize={FONT_SIZE}
              fill={BADGE_FG}
              fontFamily="monospace"
              fontStyle="bold"
              perfectDrawEnabled={false}
            />
          </Group>
        )
      })}
    </Layer>
  )
}
