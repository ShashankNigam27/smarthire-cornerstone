import { useState } from 'react'
import { Brain, Calculator, GraduationCap, Target, type LucideIcon } from 'lucide-react'
import WeightsEditor from '../WeightsEditor'
import Reveal from '../Reveal'
import { PARTS, RECOMMENDED, breakdown, type Parts } from '../../lib/weights'
import type { EducationLevel, Weights } from '../../types'

const BAR: Record<string, string> = { skills: 'bg-navy', experience: 'bg-gold', education: 'bg-ok', text: 'bg-faint' }

interface PartCard {
  key: 'skills' | 'experience' | 'education' | 'text'
  icon: LucideIcon
  title: string
  formula: string
  example: string
  note: string
}

const CARDS: PartCard[] = [
  {
    key: 'skills',
    icon: Target,
    title: 'Skills coverage',
    formula: 'matched skills ÷ required skills × 100',
    example: '4 of 5 required skills found → 80',
    note: 'Aliases count: “JS” matches “JavaScript”. A built-in list of about 100 skills knows the common aliases.',
  },
  {
    key: 'experience',
    icon: Calculator,
    title: 'Experience',
    formula: 'min(years ÷ required years, 1) × 100',
    example: '5.2 years against 6 required → 87',
    note: 'Years come from the dated jobs, with overlapping jobs merged. More than required caps at 100.',
  },
  {
    key: 'education',
    icon: GraduationCap,
    title: 'Education',
    formula: 'meets the minimum → 100, else tier ÷ required tier × 100',
    example: 'Bachelor’s against a Master’s requirement → 67',
    note: 'No degree found scores 0. Going above the minimum is never penalised.',
  },
  {
    key: 'text',
    icon: Brain,
    title: 'Text similarity',
    formula: '0.4 × keywords + 0.6 × meaning (SBERT)',
    example: 'keywords 52 and meaning 76 → 66',
    note: 'Compares the whole résumé with the whole job description. Explained in detail below.',
  },
]

const TIERS: { level: EducationLevel; label: string }[] = [
  { level: 'diploma', label: 'Diploma' },
  { level: 'bachelor', label: 'Bachelor’s' },
  { level: 'master', label: 'Master’s' },
  { level: 'phd', label: 'PhD' },
]

// Example numbers, for explanation only. They are the same ones used in the part cards above.
const EXAMPLE: Parts = { skills: 80, experience: 87, education: 67, text: 66 }

export default function ScorePlayground() {
  const [weights, setWeights] = useState<Weights>({ ...RECOMMENDED })
  const [needsExperience, setNeedsExperience] = useState(true)
  const [needsEducation, setNeedsEducation] = useState(true)

  const use = { skills: true, experience: needsExperience, education: needsEducation, text: true }
  const result = breakdown(weights, EXAMPLE, use)

  return (
    <div>
      <div className="grid gap-6 md:grid-cols-2">
        {CARDS.map((c, i) => {
          const Icon = c.icon
          return (
            <Reveal key={c.key} delay={(i % 2) * 60}>
              <div className="card h-full p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-ui bg-gold-tint text-gold-ink" aria-hidden>
                    <Icon size={18} />
                  </span>
                  <h3 className="font-heading text-lg font-semibold">{c.title}</h3>
                  <span className="ml-auto flex items-center gap-2 text-xs text-faint">
                    <span className={`inline-block h-2.5 w-2.5 rounded-full ${BAR[c.key]}`} aria-hidden />
                    default {Math.round(RECOMMENDED[c.key] * 100)}%
                  </span>
                </div>
                <p className="mt-4 rounded-ui bg-paper px-3 py-2 font-mono text-xs text-navy">{c.formula}</p>
                <p className="mt-3 text-sm font-medium">{c.example}</p>
                <p className="mt-1 text-sm text-muted">{c.note}</p>
                {c.key === 'education' && (
                  <ol className="mt-4 flex flex-wrap items-center gap-2 text-xs" aria-label="Education tiers, lowest to highest">
                    {TIERS.map((t, n) => (
                      <li key={t.level} className="flex items-center gap-2">
                        <span className="rounded-ui border border-line bg-white px-2 py-1 font-medium">
                          {n + 1} · {t.label}
                        </span>
                        {n < TIERS.length - 1 && <span className="text-faint">→</span>}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </Reveal>
          )
        })}
      </div>

      <Reveal>
        <div className="card mt-6 p-6">
          <h3 className="font-heading text-lg font-semibold">Try the weights</h3>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            This is the same arithmetic the ranking uses, on an example candidate (the four numbers above). Move a slider and the total re-computes. Switch off a minimum to see what happens when a job does not use a part.
          </p>

          <div className="mt-6 grid gap-8 lg:grid-cols-2">
            <div>
              <WeightsEditor weights={weights} job={{ minExperienceYears: needsExperience ? 6 : 0, minEducationLevel: needsEducation ? 'master' : 'none' }} onChange={setWeights} idPrefix="how-w" />
              <div className="mt-6 space-y-3 border-t border-line pt-4 text-sm">
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" className="h-4 w-4 accent-navy" checked={needsExperience} onChange={(e) => setNeedsExperience(e.target.checked)} />
                  <span>This job sets a minimum experience (6 years)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-3">
                  <input type="checkbox" className="h-4 w-4 accent-navy" checked={needsEducation} onChange={(e) => setNeedsEducation(e.target.checked)} />
                  <span>This job sets a minimum education (Master’s)</span>
                </label>
              </div>
            </div>

            <div>
              <div className="flex items-end justify-between gap-4">
                <p className="text-sm font-medium">Example candidate’s total</p>
                <p className="rounded-ui bg-gold-tint px-3 py-1 font-heading text-2xl font-medium tabular-nums text-gold-ink">{result.overall}</p>
              </div>
              <div className="mt-4 flex h-3 w-full overflow-hidden rounded-ui bg-paper" role="img" aria-label={`Total ${result.overall} out of 100`}>
                {result.rows.map((r) => (
                  <div key={r.key} className={`${BAR[r.key]} t-ui`} style={{ width: `${r.points}%`, transition: 'width 320ms ease-out' }} />
                ))}
              </div>
              <dl className="mt-5 space-y-2 text-sm">
                {result.rows.map((r) => (
                  <div key={r.key} className="flex items-center justify-between gap-4">
                    <dt className="flex items-center gap-2 text-muted">
                      <span className={`inline-block h-2.5 w-2.5 rounded-full ${BAR[r.key]}`} aria-hidden />
                      {PARTS.find((p) => p.key === r.key)?.label}
                    </dt>
                    <dd className="tabular-nums">
                      {r.score} × {Math.round(r.weight * 100)}% = {Math.round(r.points * 10) / 10}
                    </dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-4 border-t border-line pt-2 font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{result.overall}</dd>
                </div>
              </dl>
              {(!needsExperience || !needsEducation) && (
                <p className="mt-4 rounded-ui bg-paper px-3 py-2 text-xs text-muted">
                  {[!needsExperience && 'Experience', !needsEducation && 'Education'].filter(Boolean).join(' and ')} {!needsExperience && !needsEducation ? 'are' : 'is'} left out because the job sets no minimum, so its weight is shared among the parts that remain. The percentages above add up to 100 again.
                </p>
              )}
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  )
}
