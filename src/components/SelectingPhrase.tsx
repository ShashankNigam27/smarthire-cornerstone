import { useEffect, useRef, useState } from 'react'

// A phrase that is "selected" the way a person drags a mouse across it: a caret blinks, the selection sweeps along the text,
// holds, is clicked away, and starts again. It is decoration only; the text itself is always whole and readable, and with
// "reduce motion" it simply shows as selected.
//
// Nothing here is a fixed timeline. Every loop builds a fresh plan: how long the caret idles, how fast each character is
// swept (slower at the start and end of the drag, quicker in the middle, with the odd glance at the next word), how long the
// selection holds and how long before the caret returns to the start. Two loops are never identical.

const rand = (min: number, max: number) => min + Math.random() * (max - min)

interface Plan {
  idle: number // caret blinks at the start
  times: number[] // times[k] = ms into the drag at which character k becomes selected
  hold: number // finished selection stays
  clear: number // after clicking away, until the next loop
}

function makePlan(text: string): Plan {
  const base = rand(18, 30) // ms per character at a steady pace
  let t = 0
  const times: number[] = []
  for (let k = 0; k < text.length; k += 1) {
    const middle = Math.sin((Math.PI * (k + 0.5)) / text.length) // 0 at the ends, 1 in the middle
    t += base * (1.8 - 1.1 * middle) * rand(0.7, 1.4)
    if (text[k] === ' ' && Math.random() < 0.55) t += rand(35, 120) // a glance at the next word
    times.push(t)
  }
  return { idle: rand(450, 1000), times, hold: rand(1100, 2000), clear: rand(450, 850) }
}

interface View {
  selected: number // characters highlighted, counted from the start
  caret: number // the caret sits after this many characters
  blink: boolean
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function SelectingPhrase({ text }: { text: string }) {
  const reduced = reducedMotion()
  const [view, setView] = useState<View>({ selected: 0, caret: 0, blink: true })
  const plan = useRef<Plan | null>(null)

  useEffect(() => {
    if (reduced) return
    let frame = 0
    let start = performance.now()
    plan.current = makePlan(text)

    const tick = (now: number) => {
      const p = plan.current as Plan
      const drag = p.times[p.times.length - 1]
      const t = now - (start + p.idle)
      let next: View
      if (now - start < p.idle) {
        next = { selected: 0, caret: 0, blink: true }
      } else if (t < drag) {
        const n = p.times.filter((x) => x <= t).length
        next = { selected: n, caret: n, blink: false }
      } else if (t < drag + p.hold) {
        // the caret stays solid for a moment after the drag ends, then blinks again
        next = { selected: text.length, caret: text.length, blink: t - drag > 260 }
      } else if (t < drag + p.hold + p.clear) {
        const clearing = t - drag - p.hold
        // clicking away clears the highlight; a little later the caret jumps back to the start
        next = { selected: 0, caret: clearing < p.clear * 0.55 ? text.length : 0, blink: true }
      } else {
        plan.current = makePlan(text)
        start = now
        next = { selected: 0, caret: 0, blink: true }
      }
      setView((v) => (v.selected === next.selected && v.caret === next.caret && v.blink === next.blink ? v : next))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [text, reduced])

  const shown: View = reduced ? { selected: text.length, caret: text.length, blink: false } : view

  const caret = (
    <span key="caret" className="relative inline-block h-[0.86em] w-0 align-[-0.05em]">
      <span className={`absolute -left-[0.03em] top-0 h-full w-[0.06em] bg-navy ${shown.blink ? 'caret-blink' : ''}`} />
    </span>
  )

  // Cut the text at the selection edge and the caret, highlighting the part before the selection edge.
  const cuts = [...new Set([0, shown.selected, shown.caret, text.length])].sort((a, b) => a - b)
  const parts = []
  for (let i = 0; i < cuts.length - 1; i += 1) {
    const [a, b] = [cuts[i], cuts[i + 1]]
    if (!reduced && a === shown.caret) parts.push(caret)
    parts.push(
      <span key={`t${a}`} className={b <= shown.selected ? 'sel-on' : undefined}>
        {text.slice(a, b)}
      </span>,
    )
  }
  if (!reduced && shown.caret === text.length) parts.push(caret)

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden>{parts}</span>
    </>
  )
}
