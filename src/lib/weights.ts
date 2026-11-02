import type { Job, RankedCandidate, Weights } from '../types'

// The score formula on the client. It mirrors server/src/scoring.js (combine), which is the one that is saved; this copy only
// lets the ranking re-order instantly while a slider moves, and the server's numbers replace it a moment later.

export type PartKey = keyof Weights

export const PARTS: { key: PartKey; label: string; hint: string }[] = [
  { key: 'skills', label: 'Skills coverage', hint: 'Share of the required skills found in the resume' },
  { key: 'experience', label: 'Experience', hint: 'Years of experience against the minimum' },
  { key: 'education', label: 'Education', hint: 'Highest degree against the minimum' },
  { key: 'text', label: 'Text similarity', hint: 'Keyword overlap and meaning match with the job description' },
]

export const RECOMMENDED: Weights = { skills: 0.4, experience: 0.25, education: 0.15, text: 0.2 }

// Jobs saved before experience and education existed have no such keys.
export const withDefaults = (w: Partial<Weights> | undefined): Weights => ({
  skills: w?.skills ?? 0,
  experience: w?.experience ?? 0,
  education: w?.education ?? 0,
  text: w?.text ?? 0,
})

type Requirements = Pick<Job, 'minExperienceYears' | 'minEducationLevel'>

// A part is left out of the total when the job sets no minimum for it.
export function applicable(job: Requirements): Record<PartKey, boolean> {
  return { skills: true, experience: !!job.minExperienceYears, education: !!job.minEducationLevel && job.minEducationLevel !== 'none', text: true }
}

export const toPercents = (w: Weights): Weights => {
  const raw = PARTS.map((p) => w[p.key] * 100)
  const floors = raw.map(Math.floor)
  let left = 100 - floors.reduce((a, b) => a + b, 0)
  // largest remainder, so four rounded percentages always add up to exactly 100
  const order = raw.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left <= 0) break
    floors[i] += 1
    left -= 1
  }
  return { skills: floors[0], experience: floors[1], education: floors[2], text: floors[3] }
}

export const fromPercents = (p: Weights): Weights => ({ skills: p.skills / 100, experience: p.experience / 100, education: p.education / 100, text: p.text / 100 })

// Move one slider to `value` (a percent); the others share what is left in proportion to what they had, so the total stays 100.
export function rebalance(current: Weights, key: PartKey, value: number): Weights {
  const percents = toPercents(current)
  const target = Math.min(100, Math.max(0, Math.round(value)))
  const others = PARTS.map((p) => p.key).filter((k) => k !== key)
  const pool = 100 - target
  const otherTotal = others.reduce((a, k) => a + percents[k], 0)
  const next: Weights = { ...percents, [key]: target }
  if (otherTotal === 0) {
    // the others were all zero: share the rest equally
    others.forEach((k, i) => (next[k] = Math.floor(pool / others.length) + (i < pool % others.length ? 1 : 0)))
  } else {
    const shares = others.map((k) => (percents[k] / otherTotal) * pool)
    const floors = shares.map(Math.floor)
    let left = pool - floors.reduce((a, b) => a + b, 0)
    const order = shares.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0])
    for (const [, i] of order) {
      if (left <= 0) break
      floors[i] += 1
      left -= 1
    }
    others.forEach((k, i) => (next[k] = floors[i]))
  }
  return fromPercents(next)
}

// "skills 40%, experience 25%, education 15%, text similarity 20%" with parts the job does not use left out.
export function weightsLine(job: Pick<Job, 'scoringWeights' | 'minExperienceYears' | 'minEducationLevel'>): string {
  const w = withDefaults(job.scoringWeights)
  const use = applicable(job)
  const shown = PARTS.filter((p) => use[p.key] && w[p.key] > 0)
  const total = shown.reduce((a, p) => a + w[p.key], 0) || 1
  return `scored with ${shown.map((p) => `${p.label.toLowerCase()} ${Math.round((w[p.key] / total) * 100)}%`).join(', ')}`
}

export interface Parts {
  skills: number
  experience: number | null
  education: number | null
  text: number
}

export const partsOf = (c: Pick<RankedCandidate, 'skillScore' | 'experienceScore' | 'educationScore' | 'textScore'>): Parts => ({
  skills: c.skillScore,
  experience: c.experienceScore,
  education: c.educationScore,
  text: c.textScore,
})

export interface Breakdown {
  overall: number
  rows: { key: PartKey; score: number; weight: number; points: number }[]
}

// Weighted total over the parts that apply. The weights of parts the job does not use are shared among the rest.
export function breakdown(weights: Weights, parts: Parts, use: Record<PartKey, boolean>): Breakdown {
  const keys = PARTS.map((p) => p.key).filter((k) => use[k] && parts[k] !== null)
  const sum = keys.reduce((a, k) => a + weights[k], 0)
  const rows = keys.map((key) => {
    const weight = sum > 0 ? weights[key] / sum : 1 / keys.length
    const score = parts[key] as number
    return { key, score, weight, points: weight * score }
  })
  return { overall: Math.round(rows.reduce((a, r) => a + r.points, 0)), rows }
}
