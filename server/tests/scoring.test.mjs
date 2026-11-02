// The four-part score (FR4). Pure functions only: no database and no ML service needed.
import test from 'node:test'
import assert from 'node:assert/strict'
import { PART_KEYS, RECOMMENDED_WEIGHTS, combine, educationScore, experienceScore, jobWeights, parseWeights, partsFor, weightsUsable } from '../src/scoring.js'

const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0)

test('recommended weights are 40 / 25 / 15 / 20 and add up to 1', () => {
  assert.deepEqual(RECOMMENDED_WEIGHTS, { skills: 0.4, experience: 0.25, education: 0.15, text: 0.2 })
  assert.equal(Math.round(sum(RECOMMENDED_WEIGHTS) * 1e6) / 1e6, 1)
  assert.deepEqual(PART_KEYS, ['skills', 'experience', 'education', 'text'])
})

test('parseWeights: missing input falls back to the recommended weights', () => {
  assert.deepEqual(parseWeights(undefined), RECOMMENDED_WEIGHTS)
  assert.deepEqual(parseWeights(null), RECOMMENDED_WEIGHTS)
})

test('parseWeights: the old two-part shape gives experience and education no weight', () => {
  assert.deepEqual(parseWeights({ skills: 0.6, text: 0.4 }), { skills: 0.6, experience: 0, education: 0, text: 0.4 })
})

test('parseWeights: weights are rescaled to add up to 1', () => {
  const w = parseWeights({ skills: 0.6, experience: 0.6, education: 0.6, text: 0.6 })
  assert.deepEqual(w, { skills: 0.25, experience: 0.25, education: 0.25, text: 0.25 })
})

test('parseWeights: rejects negatives, values above 1, non-numbers and all zeros', () => {
  assert.equal(parseWeights({ skills: -0.1, text: 1 }), null)
  assert.equal(parseWeights({ skills: 1.5, text: 0 }), null)
  assert.equal(parseWeights({ skills: 'abc', text: 0.5 }), null)
  assert.equal(parseWeights({ skills: 0, experience: 0, education: 0, text: 0 }), null)
  assert.equal(parseWeights({ text: 0.5 }), null) // skills missing
})

test('jobWeights: older jobs without the newer keys read as zero', () => {
  assert.deepEqual(jobWeights({ scoringWeights: { skills: 0.6, text: 0.4 } }), { skills: 0.6, experience: 0, education: 0, text: 0.4 })
  assert.deepEqual(jobWeights({}), { skills: 0, experience: 0, education: 0, text: 0 })
})

test('experienceScore: share of the required years, capped at 100', () => {
  assert.equal(experienceScore(5, 2.5), 50)
  assert.equal(experienceScore(5, 5), 100)
  assert.equal(experienceScore(5, 12), 100)
  assert.equal(experienceScore(4, 1), 25)
})

test('experienceScore: not applicable without a minimum, zero when no experience was found', () => {
  assert.equal(experienceScore(0, 10), null)
  assert.equal(experienceScore(undefined, 10), null)
  assert.equal(experienceScore(5, null), 0)
  assert.equal(experienceScore(5, undefined), 0)
})

test('educationScore: meeting or beating the minimum is 100', () => {
  assert.equal(educationScore('bachelor', 'bachelor'), 100)
  assert.equal(educationScore('bachelor', 'phd'), 100)
  assert.equal(educationScore('diploma', 'master'), 100)
})

test('educationScore: below the minimum is the tier as a share of the required tier', () => {
  assert.equal(educationScore('master', 'bachelor'), 67)
  assert.equal(educationScore('phd', 'diploma'), 25)
  assert.equal(educationScore('bachelor', 'diploma'), 50)
})

test('educationScore: not applicable without a minimum, zero when no degree was found', () => {
  assert.equal(educationScore('none', 'phd'), null)
  assert.equal(educationScore(undefined, 'phd'), null)
  assert.equal(educationScore('bachelor', null), 0)
})

test('combine: weighted total of the four parts', () => {
  const { overall } = combine(RECOMMENDED_WEIGHTS, { skills: 100, experience: 40, education: 100, text: 50 })
  assert.equal(overall, 75) // 40 + 10 + 15 + 10
})

test('combine: perfect parts give 100 and empty parts give 0', () => {
  assert.equal(combine(RECOMMENDED_WEIGHTS, { skills: 100, experience: 100, education: 100, text: 100 }).overall, 100)
  assert.equal(combine(RECOMMENDED_WEIGHTS, { skills: 0, experience: 0, education: 0, text: 0 }).overall, 0)
})

test('combine: a part that does not apply gives its weight to the others in proportion', () => {
  const { overall, effective } = combine(RECOMMENDED_WEIGHTS, { skills: 90, experience: null, education: null, text: 60 })
  assert.ok(Math.abs(effective.skills - 2 / 3) < 1e-9)
  assert.ok(Math.abs(effective.text - 1 / 3) < 1e-9)
  assert.equal(effective.experience, undefined)
  assert.equal(overall, 80)
})

test('combine: the effective weights always add up to 1', () => {
  const { effective } = combine({ skills: 0.1, experience: 0.7, education: 0.1, text: 0.1 }, { skills: 50, experience: null, education: 80, text: 20 })
  assert.ok(Math.abs(sum(effective) - 1) < 1e-9)
})

test('combine: a total always stays between 0 and 100', () => {
  for (const s of [0, 37, 100]) for (const t of [0, 64, 100]) {
    const { overall } = combine(RECOMMENDED_WEIGHTS, { skills: s, experience: 100, education: 100, text: t })
    assert.ok(overall >= 0 && overall <= 100)
  }
})

test('combine: when the applicable parts have no weight they are shared equally', () => {
  const { overall } = combine({ skills: 0, experience: 1, education: 0, text: 0 }, { skills: 80, experience: null, education: null, text: 40 })
  assert.equal(overall, 60)
})

test('weightsUsable: needs weight on a part that applies to the job', () => {
  const noMinimums = { minExperienceYears: 0, minEducationLevel: 'none' }
  assert.ok(weightsUsable(noMinimums, { skills: 0.5, experience: 0.5, education: 0, text: 0 }))
  assert.ok(!weightsUsable(noMinimums, { skills: 0, experience: 1, education: 0, text: 0 }))
  assert.ok(weightsUsable({ minExperienceYears: 3, minEducationLevel: 'none' }, { skills: 0, experience: 1, education: 0, text: 0 }))
  assert.ok(weightsUsable({ minExperienceYears: 0, minEducationLevel: 'master' }, { skills: 0, experience: 0, education: 1, text: 0 }))
})

test('partsFor: reads sub-scores from the score and the parsed resume', () => {
  const job = { minExperienceYears: 4, minEducationLevel: 'master' }
  const parts = partsFor(job, { totalExperienceYears: 2, highestEducation: 'bachelor' }, { skillScore: 75, textScore: 30 })
  assert.deepEqual(parts, { skills: 75, experience: 50, education: 67, text: 30 })
})
