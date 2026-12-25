// The deck draws every control again on every frame. This turns that into a list React only hears about when
// something in it changed, and settles who is right about a value: the deck, or the hand on the control.
import { useSyncExternalStore } from "react"

export const BUTTON = 0,
  MAIN = 1,
  SLIDER = 2,
  SEGMENTS = 3,
  SWITCH = 4,
  QUIET = 5

export type Control = {
  id: number
  kind: number
  x: number
  y: number
  w: number
  h: number
  value: number
  min: number
  max: number
  tint?: string
  ink?: string
  disabled: boolean
  label: string
  symbol: string
  dark: boolean
  bare: boolean
  leaving?: boolean
}
export type Panel = {
  id: number
  x: number
  y: number
  w: number
  h: number
  radius: number
  tint?: string
  clear: boolean
  dark: boolean
  leaving?: boolean
}
export type Place = { index: number; total: number; shown: boolean }
type Item = { id: number; leaving?: boolean }

const FADE = 180 // milliseconds, as in stage.css

function same(a: object, b: object) {
  const x = a as Record<string, unknown>,
    y = b as Record<string, unknown>
  return Object.keys({ ...x, ...y }).every((k) => x[k] === y[k])
}

class Cell<T> {
  private listeners = new Set<() => void>()
  value: T
  constructor(value: T) {
    this.value = value
  }
  set(value: T) {
    this.value = value
    for (const f of this.listeners) f()
  }
  subscribe = (f: () => void) => {
    this.listeners.add(f)
    return () => void this.listeners.delete(f)
  }
  get = () => this.value
}
export const useCell = <T>(cell: Cell<T>) =>
  useSyncExternalStore(cell.subscribe, cell.get)

export const controls = new Cell<Control[]>([]),
  panels = new Cell<Panel[]>([]),
  place = new Cell<Place>({ index: 0, total: 0, shown: false })

/** Takes what a frame declared, keeping objects that did not change and letting go of missing ones after a fade. */
function settle<T extends Item>(cell: Cell<T[]>, next: T[]) {
  const before = cell.value
  const old = new Map(before.map((it) => [it.id, it]))
  const list = next.map((it) => {
    const was = old.get(it.id)
    old.delete(it.id)
    return was && same(was, it) ? was : it
  })
  for (const it of old.values()) {
    if (it.leaving) list.push(it)
    else {
      const gone = { ...it, leaving: true }
      list.push(gone)
      setTimeout(
        () => cell.set(cell.value.filter((other) => other !== gone)),
        FADE
      )
    }
  }
  if (list.length !== before.length || list.some((it, i) => it !== before[i]))
    cell.set(list)
}

let events: Map<number, number>
let frame = 0
// A value someone just set. The frame that takes an edit still declares the value from before it, so the deck is
// believed again only from the frame after that, and while a slider is held it is not believed at all.
const ours = new Map<number, { value: number; until: number }>()

export function connect(to: Map<number, number>) {
  events = to
}
export function send(id: number, value: number, held = false) {
  events.set(id, value)
  ours.set(id, { value, until: held ? Infinity : frame + 1 })
  controls.set(controls.value.map((c) => (c.id === id ? { ...c, value } : c)))
}
export function press(id: number) {
  events.set(id, 1)
}
export function letGo(id: number) {
  const it = ours.get(id)
  if (it) it.until = frame + 1
}
export function show(nextControls: Control[], nextPanels: Panel[]) {
  frame++
  for (const c of nextControls) {
    const mine = ours.get(c.id)
    if (!mine) continue
    if (frame <= mine.until) c.value = mine.value
    else ours.delete(c.id)
  }
  settle(panels, nextPanels)
  settle(controls, nextControls)
}
