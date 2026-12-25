// Stage's controls on the web: shadcn components, magnified to the size the deck gave them.
import { memo, type CSSProperties, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { createPortal } from "react-dom"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { Symbol } from "./symbols"
import * as store from "./store"
import "./index.css"

const NATURAL = 36 // px: the height these components are designed at, the same as macOS's largest
const TYPE = 14.5,
  SMALLEST = 9

const ruler = document.createElement("canvas").getContext("2d")!
/** The size that fits words in the room they have. They are set smaller, never cut off. */
function fit(words: string[], room: number, weight: number) {
  ruler.font = `${weight} ${TYPE}px system-ui, sans-serif`
  const widest = Math.max(...words.map((w) => ruler.measureText(w).width))
  return Math.max(SMALLEST, Math.min(TYPE, (TYPE * room) / widest))
}

function Segments({ c, width }: { c: store.Control; width: number }) {
  const words = c.label.split("\n"),
    n = words.length,
    tabs = c.min > 0.5
  const size = { fontSize: fit(words, width / n - 16, 500) }
  // One pill that slides, under labels of equal width.
  const pill = (
    <span
      aria-hidden
      className={cn(
        "absolute inset-y-0 left-0 rounded-full p-0.5 transition-transform duration-250 ease-[cubic-bezier(0.32,0.72,0,1)]",
        c.value >= n && "opacity-0"
      )}
      style={{
        width: `${100 / n}%`,
        transform: `translateX(${Math.min(c.value, n - 1) * 100}%)`,
      }}
    >
      <span
        className={cn(
          "block size-full rounded-full",
          tabs ? "bg-(--chosen) shadow-sm" : "bg-primary"
        )}
      />
    </span>
  )
  const track = cn(
    "relative h-full w-full gap-0 rounded-full bg-muted p-0",
    c.bare && "glass"
  )
  const item =
    "relative h-full flex-1 rounded-full bg-transparent! px-2 hover:bg-transparent"
  const pick = (i: number) => i !== c.value && store.send(c.id, i)
  if (tabs)
    return (
      <Tabs
        value={c.value}
        onValueChange={(v) => pick(Number(v))}
        className="h-full w-full"
      >
        <TabsList className={cn(track, "h-full!")}>
          {pill}
          {words.map((w, i) => (
            <TabsTrigger
              key={i}
              value={i}
              disabled={c.disabled}
              style={size}
              className={cn(item, "text-foreground dark:text-foreground")}
            >
              {w}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
    )
  return (
    <ToggleGroup
      value={[String(c.value)]}
      disabled={c.disabled}
      onValueChange={(v) => v.length && pick(Number(v[0]))}
      className={track}
    >
      {pill}
      {words.map((w, i) => (
        <ToggleGroupItem
          key={i}
          value={String(i)}
          style={size}
          className={cn(
            item,
            "text-foreground aria-pressed:text-primary-foreground"
          )}
        >
          {w}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function Face({ c, width }: { c: store.Control; width: number }) {
  if (c.kind === store.SLIDER)
    return (
      <Slider
        aria-label={c.label}
        className="flex h-full w-full items-center"
        disabled={c.disabled}
        value={[c.value]}
        min={c.min}
        max={c.max}
        step={(c.max - c.min) / 1000}
        onValueChange={(v) =>
          store.send(c.id, Array.isArray(v) ? v[0] : (v as number), true)
        }
        onValueCommitted={() => store.letGo(c.id)}
      />
    )
  if (c.kind === store.SWITCH)
    return (
      <Switch
        aria-label={c.label}
        disabled={c.disabled}
        checked={c.value > 0.5}
        onCheckedChange={(on) => store.send(c.id, +on)}
        className={cn(c.bare && "not-data-checked:glass")}
      />
    )
  if (c.kind === store.SEGMENTS) return <Segments c={c} width={width} />
  const room = width - 24 - (c.symbol && c.label ? 22 : 0)
  return (
    <Button
      variant={
        c.kind === store.MAIN
          ? "default"
          : c.kind === store.QUIET
            ? "ghost"
            : "secondary"
      }
      aria-label={c.label || c.symbol}
      disabled={c.disabled}
      onClick={() => store.press(c.id)}
      style={{ fontSize: fit([c.label], room, 600) }}
      className={cn(
        "size-full font-semibold active:scale-97 active:not-aria-[haspopup]:translate-y-0",
        c.kind === store.BUTTON && c.bare && "glass hover:brightness-110",
        c.kind === store.MAIN && "hover:bg-primary hover:brightness-110"
      )}
    >
      {c.symbol && <Symbol name={c.symbol} />}
      {c.label}
    </Button>
  )
}

const at = (it: { x: number; y: number; w: number; h: number }) =>
  ({ left: it.x, top: it.y, width: it.w, height: it.h }) as CSSProperties

const One = memo(function One({ c }: { c: store.Control }) {
  const sw = c.kind === store.SWITCH
  // Luma's switch is 44 by 20 where macOS's is 54 by 24, so it is magnified a little further.
  const zoom = sw ? Math.min(c.h / 30, c.w / 44) : c.h / NATURAL
  const width = c.w / zoom
  return (
    <div
      className={cn("appear absolute", c.dark && "dark")}
      data-leaving={c.leaving || undefined}
      style={at(c)}
    >
      <div
        className="flex items-center justify-center text-foreground"
        style={
          {
            width,
            height: c.h / zoom,
            transform: `scale(${zoom})`,
            transformOrigin: "0 0",
            ...(c.tint && {
              "--primary": c.tint,
              "--primary-foreground": c.ink,
            }),
          } as CSSProperties
        }
      >
        <Face c={c} width={width} />
      </div>
    </div>
  )
})

const Pane = memo(function Pane({ p }: { p: store.Panel }) {
  return (
    <div
      className={cn("appear absolute overflow-hidden glass", p.dark && "dark")}
      data-leaving={p.leaving || undefined}
      style={{
        ...at(p),
        borderRadius: p.radius,
        ...(p.clear && { backgroundColor: "transparent" }),
      }}
    >
      {p.tint && <div className="size-full" style={{ background: p.tint }} />}
    </div>
  )
})

function Nav({ go }: { go: (by: number) => void }) {
  const { index, total, shown } = store.useCell(store.place)
  const step = (by: number, name: string, symbol: string, off: boolean) => (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={name}
      disabled={off}
      onClick={() => go(by)}
    >
      <Symbol name={symbol} />
    </Button>
  )
  return (
    <nav
      className={cn(
        "dark absolute right-9 bottom-7 flex items-center gap-1 rounded-full glass p-1 text-foreground transition-opacity duration-150 focus-within:opacity-100 hover:opacity-100",
        shown ? "opacity-100" : "opacity-20"
      )}
      style={{ transform: "scale(1.45)", transformOrigin: "100% 100%" }}
    >
      {step(-1, "Previous slide", "chevron.left", !index)}
      <span className="min-w-12 text-center text-[13px] font-medium tabular-nums">
        {index + 1} / {total}
      </span>
      {step(1, "Next slide", "chevron.right", index >= total - 1)}
    </nav>
  )
}

function App({ glass, go }: { glass: Element; go: (by: number) => void }) {
  const controls = store.useCell(store.controls),
    panels = store.useCell(store.panels)
  const under: ReactNode = panels.map((p) => <Pane key={p.id} p={p} />)
  return (
    <>
      {createPortal(under, glass)}
      {controls.map((c) => (
        <One key={c.id} c={c} />
      ))}
      <Nav go={go} />
    </>
  )
}

/**
 * Puts the controls in `ui` and the glass panels in `glass`, two layers in canvas units with room between them for
 * the words on the panels. Edits go into `events`, by control id.
 */
export function mount(
  ui: HTMLElement,
  glass: HTMLElement,
  events: Map<number, number>,
  go: (by: number) => void
) {
  store.connect(events)
  createRoot(ui).render(<App glass={glass} go={go} />)
  // A click must not leave a control holding the arrow keys, which change slides. Tab still reaches them all.
  ui.addEventListener("click", (e) => {
    if (e.detail) (document.activeElement as HTMLElement | null)?.blur()
  })
  ui.addEventListener("pointerup", () =>
    requestAnimationFrame(() => {
      const held = document.activeElement
      if (held instanceof HTMLElement && ui.contains(held)) held.blur()
    })
  )
}
export const show = store.show
export const where = (index: number, total: number, shown: boolean) =>
  store.place.set({ index, total, shown })
