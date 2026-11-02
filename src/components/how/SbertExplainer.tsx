import type { ReactNode } from 'react'
import { ArrowDown, ChevronRight, Cpu, Lock, Scale, Timer, WandSparkles, type LucideIcon } from 'lucide-react'
import Reveal from '../Reveal'

// Every similarity number on this page was measured with the model SmartHire uses (all-MiniLM-L6-v2).

interface Line {
  text: string
  shared: string | null
  meaning: number
  note: string
}
interface Example {
  job: string
  lines: [Line, Line]
}

const EXAMPLES: Example[] = [
  {
    job: 'Data visualization and business intelligence reporting',
    lines: [
      { text: 'Built dashboards in Tableau for the sales team.', shared: null, meaning: 0.43, note: 'Different words, same skill' },
      { text: 'Plumbing repair and installation of water heaters.', shared: null, meaning: 0.17, note: 'Unrelated work' },
    ],
  },
  {
    job: 'Management experience and people leadership',
    lines: [
      { text: 'Led a team of 5 engineers and mentored junior developers.', shared: null, meaning: 0.36, note: 'Leadership, in other words' },
      { text: 'Experience cooking pasta for large restaurants.', shared: 'experience', meaning: 0.11, note: 'Shares a word, not the meaning' },
    ],
  },
]

// Decorative stand-in for a 384-number vector. The heights are not real values; the picture only shows the idea.
const BARS = Array.from({ length: 28 }, (_, i) => 18 + 82 * Math.abs(Math.sin(i * 1.7 + 0.6) * Math.cos(i * 0.45)))

function MiniVector({ shift = 0 }: { shift?: number }) {
  return (
    <div className="flex h-10 items-end gap-[2px]" aria-hidden>
      {BARS.map((_, i) => (
        <span key={i} className="w-[3px] bg-navy/70" style={{ height: `${Math.max(14, BARS[(i + shift) % BARS.length])}%` }} />
      ))}
    </div>
  )
}

interface Stage {
  title: string
  body: string
  visual: ReactNode
}

const STAGES: Stage[] = [
  {
    title: 'The résumé’s text',
    body: 'The text read from the file. In a blind job this is the redacted copy: no name, gender words, age or schools.',
    visual: (
      <div className="space-y-1.5" aria-hidden>
        {[92, 100, 78, 96, 64].map((w, i) => (
          <span key={i} className="block h-1.5 rounded-full bg-line" style={{ width: `${w}%` }} />
        ))}
      </div>
    ),
  },
  {
    title: 'Cut into chunks',
    body: 'Pieces of up to 160 words (at most 16), because the model reads about 256 word pieces at a time.',
    visual: (
      <div className="grid grid-cols-3 gap-1.5" aria-hidden>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} className="h-4 rounded-ui border border-line bg-white" />
        ))}
      </div>
    ),
  },
  {
    title: 'Each chunk becomes 384 numbers',
    body: 'The model turns a chunk into a list of 384 numbers. Chunks that mean similar things get similar lists.',
    visual: <MiniVector />,
  },
  {
    title: 'Averaged into one vector',
    body: 'The chunk lists are averaged into one for the whole résumé. The job description gets the same treatment once, and is remembered for every résumé in that job.',
    visual: <MiniVector shift={9} />,
  },
  {
    title: 'Compared with the job',
    body: 'The two lists are compared by cosine similarity: how closely they point the same way. Higher means closer in meaning.',
    visual: (
      <svg viewBox="0 0 80 44" className="h-10 w-full" aria-hidden>
        <line x1="8" y1="38" x2="64" y2="12" className="stroke-navy" strokeWidth="2" />
        <line x1="8" y1="38" x2="72" y2="28" className="stroke-gold" strokeWidth="2" />
        <path d="M34 29 A26 26 0 0 1 35 27" className="stroke-faint" strokeWidth="1.5" fill="none" />
      </svg>
    ),
  },
  {
    title: 'Stretched to 0–100',
    body: 'A similarity of 0.25 or less counts as 0 and 0.75 or more as 100, with a straight line between. That is the “meaning” score.',
    visual: (
      <div className="flex h-10 items-center gap-1" aria-hidden>
        {[10, 30, 50, 75, 100].map((o) => (
          <span key={o} className="h-2.5 flex-1 rounded-full bg-gold" style={{ opacity: o / 100 }} />
        ))}
      </div>
    ),
  },
]

const REASONS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: WandSparkles, title: 'It reads meaning, not just words', body: 'A résumé that says “built dashboards” matches a job asking for “data visualization”. Keyword counting alone misses that.' },
  { icon: Timer, title: 'Fast enough for a batch', body: 'About 20 milliseconds per résumé on an ordinary CPU, so 200 résumés need no GPU and no long wait.' },
  { icon: Cpu, title: 'Small and self-contained', body: 'The model is about 90 MB and runs inside the ML service. It loads once, when the service starts.' },
  { icon: Lock, title: 'Résumés stay on your server', body: 'Nothing is sent to an outside AI service, so candidate data never leaves the system, and there is no per-résumé cost.' },
  { icon: Scale, title: 'Explainable and repeatable', body: 'It produces a number, not a verdict. The same résumé and job always give the same number, shown beside the keyword score on every candidate.' },
]

// Position on a 0–1 similarity axis, as a percentage of the track width.
const at = (v: number) => `${v * 100}%`

const TRACK_Y = 128

// Markers above the track. Labels sit on two rows so neighbours never overlap, with a hairline down to the track.
const MARKERS = [
  { v: 0.23, row: 0, label: 'Unrelated work', sub: 'chef, nurse, retail · 0.23 → 0' },
  { v: 0.39, row: 1, label: 'No analytics background', sub: 'a sample résumé · 0.39 → 28' },
  { v: 0.5, row: 0, label: 'Neighbouring field', sub: 'software developer · 0.50 → 50' },
  { v: 0.685, row: 1, label: 'Real analyst résumés', sub: '0.63 to 0.74 → 76 to 98' },
]

export default function SbertExplainer() {
  return (
    <div className="space-y-8">
      {/* 1. the same words are not the same meaning */}
      <div>
        <div className="grid gap-6 lg:grid-cols-2">
          {EXAMPLES.map((ex, i) => (
            <Reveal key={ex.job} delay={i * 60}>
              <div className="card h-full p-6">
                <p className="text-xs font-medium uppercase tracking-wide text-faint">The job asks for</p>
                <p className="mt-2 rounded-ui bg-paper px-3 py-2 text-sm font-medium">“{ex.job}”</p>
                <p className="mt-6 text-xs font-medium uppercase tracking-wide text-faint">A résumé line, and how close it is in meaning</p>
                <ul className="mt-3 space-y-5">
                  {ex.lines.map((l) => (
                    <li key={l.text}>
                      <p className="text-sm">“{l.text}”</p>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="relative h-2 flex-1 rounded-full bg-paper" role="img" aria-label={`Meaning similarity ${l.meaning}`}>
                          <div className={`absolute inset-y-0 left-0 rounded-full ${l.meaning >= 0.3 ? 'bg-gold' : 'bg-faint'}`} style={{ width: `${l.meaning * 100}%` }} />
                        </div>
                        <span className="w-10 text-right text-sm font-semibold tabular-nums">{l.meaning.toFixed(2)}</span>
                      </div>
                      <p className="mt-1.5 text-xs text-faint">
                        {l.note} · shared words with the job: <span className="font-medium text-muted">{l.shared ?? 'none'}</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
        <p className="mt-4 max-w-3xl text-sm text-muted">
          Keyword matching counts shared words, so in the second example it would link the cooking line to the job through the word “experience” and miss the leadership line completely. Meaning ranks them the right way round.
        </p>
      </div>

      {/* 2. what happens to a résumé */}
      <div>
        <h3 className="font-heading text-lg font-semibold">What the model does with a résumé</h3>
        <ol className="mt-4 grid gap-4 md:grid-cols-3 xl:grid-cols-6">
          {STAGES.map((s, i) => (
            <li key={s.title} className="relative">
              <Reveal delay={i * 50} className="h-full">
                <div className="card flex h-full flex-col p-4">
                  <span className="text-xs font-medium tabular-nums text-faint">{i + 1}</span>
                  <div className="mt-2 flex h-14 items-center">
                    <div className="w-full">{s.visual}</div>
                  </div>
                  <h4 className="mt-3 text-sm font-semibold">{s.title}</h4>
                  <p className="mt-1 text-xs text-muted">{s.body}</p>
                </div>
              </Reveal>
              {i < STAGES.length - 1 && (
                <span className="absolute -right-[14px] top-1/2 z-10 hidden -translate-y-1/2 text-gold xl:block" aria-hidden>
                  <ChevronRight size={18} className="nudge-x" />
                </span>
              )}
              {i < STAGES.length - 1 && (
                <span className="flex justify-center pt-3 text-gold md:hidden" aria-hidden>
                  <ArrowDown size={18} className="nudge-y" />
                </span>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-faint">The bars are an illustration of the idea; the real lists hold 384 numbers.</p>
      </div>

      {/* 3. where résumés land */}
      <Reveal>
        <div className="card p-6">
          <h3 className="font-heading text-lg font-semibold">Where real résumés land on the scale</h3>
          <p className="mt-2 max-w-3xl text-sm text-muted">
            Measured against a data-analyst job description. Averaged over a whole résumé, similarities sit in a narrow band, so SmartHire stretches 0.25 to 0.75 onto 0 to 100. Those two limits were chosen from these measurements, not trained, and should be re-tuned on labelled data.
          </p>
          <div className="mt-6 overflow-x-auto pb-2">
            <div className="relative mx-8 min-w-[600px]" style={{ height: TRACK_Y + 56 }}>
              <div className="absolute inset-x-0 h-2 rounded-full bg-paper" style={{ top: TRACK_Y }} />
              <div className="absolute h-2 bg-gold-tint" style={{ top: TRACK_Y, left: at(0.25), width: `${(0.75 - 0.25) * 100}%` }} />
              <div className="absolute h-2 rounded-full bg-navy" style={{ top: TRACK_Y, left: at(0.63), width: `${(0.74 - 0.63) * 100}%` }} aria-hidden />

              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <span key={t} className="absolute -translate-x-1/2 text-[11px] tabular-nums text-faint" style={{ top: TRACK_Y + 16, left: at(t) }}>
                  {t.toFixed(2)}
                </span>
              ))}
              {[
                { v: 0.25, label: '0 points' },
                { v: 0.75, label: '100 points' },
              ].map((e) => (
                <span key={e.label} className="absolute -translate-x-1/2 whitespace-nowrap text-xs font-medium text-gold-ink" style={{ top: TRACK_Y + 34, left: at(e.v) }}>
                  {e.label}
                </span>
              ))}

              {MARKERS.map((m) => {
                const top = m.row * 54
                return (
                  <div key={m.label}>
                    <span className="absolute w-px bg-line" style={{ left: at(m.v), top: top + 34, height: TRACK_Y - top - 34 }} aria-hidden />
                    <div className="absolute -translate-x-1/2 text-center" style={{ left: at(m.v), top }}>
                      <p className="whitespace-nowrap text-xs font-semibold">{m.label}</p>
                      <p className="whitespace-nowrap text-[11px] text-faint">{m.sub}</p>
                    </div>
                    <span className="absolute h-3 w-3 -translate-x-1/2 rounded-full border-2 border-white bg-navy shadow-hair" style={{ left: at(m.v), top: TRACK_Y - 2 }} aria-hidden />
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </Reveal>

      {/* 4. why this model */}
      <div>
        <h3 className="font-heading text-lg font-semibold">Why SBERT, and not something else</h3>
        <ul className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {REASONS.map((r, i) => {
            const Icon = r.icon
            return (
              <li key={r.title}>
                <Reveal delay={(i % 3) * 50} className="h-full">
                  <div className="card h-full p-6">
                    <span className="flex h-9 w-9 items-center justify-center rounded-ui bg-gold-tint text-gold-ink" aria-hidden>
                      <Icon size={18} />
                    </span>
                    <h4 className="mt-4 text-sm font-semibold">{r.title}</h4>
                    <p className="mt-1 text-sm text-muted">{r.body}</p>
                  </div>
                </Reveal>
              </li>
            )
          })}
          <li>
            <Reveal delay={100} className="h-full">
              <div className="h-full rounded-ui border border-dashed border-faint/50 bg-white p-6">
                <h4 className="text-sm font-semibold">What it does not do</h4>
                <ul className="mt-2 space-y-2 text-sm text-muted">
                  <li>It does not judge a candidate, write explanations or read names.</li>
                  <li>It is about 12% of the total at the default weights (60% of the 20% text part).</li>
                  <li>If the model cannot load, text similarity falls back to keywords only, and every candidate says so.</li>
                </ul>
              </div>
            </Reveal>
          </li>
        </ul>
      </div>
    </div>
  )
}
