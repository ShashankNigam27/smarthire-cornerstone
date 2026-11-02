import { describe, expect, it } from 'vitest'
import type { Weights } from '../types'
import { RECOMMENDED, applicable, breakdown, fromPercents, partsOf, rebalance, toPercents, weightsLine, withDefaults } from './weights'

const sum = (w: Weights) => w.skills + w.experience + w.education + w.text
const both = { minExperienceYears: 3, minEducationLevel: 'bachelor' } as const
const neither = { minExperienceYears: 0, minEducationLevel: 'none' } as const

describe('toPercents', () => {
  it('turns the recommended weights into 40 / 25 / 15 / 20', () => {
    expect(toPercents(RECOMMENDED)).toEqual({ skills: 40, experience: 25, education: 15, text: 20 })
  })

  it('always adds up to exactly 100, even when rounding would not', () => {
    const awkward: Weights = { skills: 1 / 3, experience: 1 / 3, education: 1 / 3, text: 0 }
    const p = toPercents(awkward)
    expect(sum(p)).toBe(100)
    expect(Math.max(p.skills, p.experience, p.education) - Math.min(p.skills, p.experience, p.education)).toBeLessThanOrEqual(1)
  })
})

describe('rebalance (the sliders)', () => {
  it('moves one slider to the value asked for', () => {
    expect(toPercents(rebalance(RECOMMENDED, 'skills', 70)).skills).toBe(70)
  })

  it('keeps the four weights adding up to 100% after every move', () => {
    for (const key of ['skills', 'experience', 'education', 'text'] as const) {
      for (const value of [0, 1, 17, 50, 83, 100]) {
        expect(sum(toPercents(rebalance(RECOMMENDED, key, value)))).toBe(100)
      }
    }
  })

  it('shares what is left among the others in proportion', () => {
    // skills 40 -> 70 leaves 30 for the others, which held 25 / 15 / 20 (total 60): ideally 12.5 / 7.5 / 10.
    const p = toPercents(rebalance(RECOMMENDED, 'skills', 70))
    expect(p.text).toBe(10)
    expect(p.experience + p.education).toBe(20)
    expect(Math.abs(p.experience - 12.5)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(p.education - 7.5)).toBeLessThanOrEqual(0.5)
  })

  it('shares equally when the others were all zero', () => {
    const only: Weights = { skills: 1, experience: 0, education: 0, text: 0 }
    expect(toPercents(rebalance(only, 'skills', 40))).toEqual({ skills: 40, experience: 20, education: 20, text: 20 })
  })

  it('clamps to 0..100', () => {
    expect(toPercents(rebalance(RECOMMENDED, 'text', 250)).text).toBe(100)
    expect(toPercents(rebalance(RECOMMENDED, 'text', -5)).text).toBe(0)
  })

  it('round-trips through percents', () => {
    expect(fromPercents(toPercents(RECOMMENDED))).toEqual(RECOMMENDED)
  })
})

describe('withDefaults and applicable', () => {
  it('fills in the two parts that older jobs lack with zero', () => {
    expect(withDefaults({ skills: 0.6, text: 0.4 })).toEqual({ skills: 0.6, experience: 0, education: 0, text: 0.4 })
    expect(withDefaults(undefined)).toEqual({ skills: 0, experience: 0, education: 0, text: 0 })
  })

  it('leaves out experience and education when the job sets no minimum', () => {
    expect(applicable(neither)).toEqual({ skills: true, experience: false, education: false, text: true })
    expect(applicable(both)).toEqual({ skills: true, experience: true, education: true, text: true })
  })
})

describe('breakdown (mirrors the server formula)', () => {
  const use = applicable(both)

  it('weights the four parts', () => {
    const b = breakdown(RECOMMENDED, { skills: 100, experience: 40, education: 100, text: 50 }, use)
    expect(b.overall).toBe(75) // same case as server/tests/scoring.test.mjs
    expect(b.rows.map((r) => r.key)).toEqual(['skills', 'experience', 'education', 'text'])
  })

  it('shares the weight of a part that does not apply', () => {
    const b = breakdown(RECOMMENDED, { skills: 90, experience: null, education: null, text: 60 }, applicable(neither))
    expect(b.overall).toBe(80) // same case as the server test
    expect(b.rows).toHaveLength(2)
    expect(b.rows.reduce((a, r) => a + r.weight, 0)).toBeCloseTo(1)
  })

  it('skips a part with no score even if the job uses it', () => {
    const b = breakdown(RECOMMENDED, { skills: 80, experience: null, education: 100, text: 80 }, use)
    expect(b.rows.map((r) => r.key)).not.toContain('experience')
  })

  it('points add up to the overall score', () => {
    const b = breakdown(RECOMMENDED, { skills: 61, experience: 33, education: 100, text: 47 }, use)
    expect(Math.round(b.rows.reduce((a, r) => a + r.points, 0))).toBe(b.overall)
  })
})

describe('weightsLine', () => {
  it('describes the parts in use and shows percentages that add up', () => {
    expect(weightsLine({ scoringWeights: RECOMMENDED, ...both })).toBe('scored with skills coverage 40%, experience 25%, education 15%, text similarity 20%')
  })

  it('leaves out parts the job does not use and renormalises', () => {
    expect(weightsLine({ scoringWeights: RECOMMENDED, ...neither })).toBe('scored with skills coverage 67%, text similarity 33%')
  })
})

describe('partsOf', () => {
  it('reads the four sub-scores from a candidate', () => {
    expect(partsOf({ skillScore: 1, experienceScore: null, educationScore: 3, textScore: 4 })).toEqual({ skills: 1, experience: null, education: 3, text: 4 })
  })
})
