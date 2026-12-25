// Decks name symbols the Apple way. These are the Lucide drawings closest to them.
import * as L from "lucide-react"

const SYMBOLS: Record<string, L.LucideIcon> = {
  "arrow.clockwise": L.RotateCw,
  "arrow.counterclockwise": L.RotateCcw,
  "arrow.down": L.ArrowDown,
  "arrow.left": L.ArrowLeft,
  "arrow.right": L.ArrowRight,
  "arrow.trianglehead.clockwise": L.RotateCw,
  "arrow.trianglehead.counterclockwise": L.RotateCcw,
  "arrow.up": L.ArrowUp,
  "arrow.up.left.and.arrow.down.right": L.Maximize2,
  "backward.fill": L.Rewind,
  bolt: L.Zap,
  "chart.bar": L.ChartColumn,
  checkmark: L.Check,
  "chevron.down": L.ChevronDown,
  "chevron.left": L.ChevronLeft,
  "chevron.right": L.ChevronRight,
  "chevron.up": L.ChevronUp,
  drop: L.Droplet,
  ellipsis: L.Ellipsis,
  equal: L.Equal,
  "exclamationmark.octagon": L.OctagonAlert,
  "exclamationmark.triangle": L.TriangleAlert,
  eye: L.Eye,
  "eye.slash": L.EyeOff,
  flag: L.Flag,
  flame: L.Flame,
  "forward.fill": L.FastForward,
  gearshape: L.Settings,
  "hand.point.right": L.Pointer,
  "hand.tap": L.Pointer,
  heart: L.Heart,
  house: L.House,
  "info.circle": L.Info,
  leaf: L.Leaf,
  lightbulb: L.Lightbulb,
  lock: L.Lock,
  magnifyingglass: L.Search,
  minus: L.Minus,
  moon: L.Moon,
  "paintbrush.pointed": L.Paintbrush,
  paperplane: L.Send,
  pause: L.Pause,
  play: L.Play,
  plus: L.Plus,
  "point.topleft.down.to.point.bottomright.curvepath": L.Spline,
  "questionmark.circle": L.CircleQuestionMark,
  scissors: L.Scissors,
  scope: L.Crosshair,
  shuffle: L.Shuffle,
  "slider.horizontal.3": L.SlidersHorizontal,
  sparkles: L.Sparkles,
  "speaker.wave.2": L.Volume2,
  star: L.Star,
  stop: L.Square,
  "sun.max": L.Sun,
  timer: L.Timer,
  trash: L.Trash2,
  wind: L.Wind,
  xmark: L.X,
}
// Filling these keeps their shape. A filled octagon or crosshair would lose what is drawn inside it.
const SOLID = new Set([
  "play",
  "pause",
  "stop",
  "heart",
  "star",
  "drop",
  "flame",
  "bolt",
  "paperplane",
  "flag",
  "moon",
  "backward",
  "forward",
])
const missing = new Set<string>()

export function Symbol({ name }: { name: string }) {
  const plain = name.replace(/\.fill$/, "")
  const Icon = SYMBOLS[name] ?? SYMBOLS[plain]
  if (!Icon) {
    if (!missing.has(name))
      console.warn(
        `No drawing for "${name}": add one to web/controls/src/symbols.tsx`
      )
    missing.add(name)
    return null
  }
  return (
    <Icon
      aria-hidden
      strokeWidth={2.4}
      fill={name !== plain && SOLID.has(plain) ? "currentColor" : "none"}
    />
  )
}
