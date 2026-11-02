import { Resume, Score } from './models.js'

// FR4: the four-part score. These pure functions are the only place the formula lives. The pipeline uses them when a
// resume is scored, and every recompute (new weights, edited requirements) uses them too, so the numbers always agree.

export const PART_KEYS = ['skills', 'experience', 'education', 'text']
export const RECOMMENDED_WEIGHTS = { skills: 0.4, experience: 0.25, education: 0.15, text: 0.2 }
const LEVEL_RANK = { none: 0, diploma: 1, bachelor: 2, master: 3, phd: 4 }

// Accepts the four weights, or the older { skills, text } pair (experience and education then count for nothing, so older
// jobs keep their ranking). Returns weights that sum to 1, or null if they are unusable.
export function parseWeights(input) {
  if (input == null) return { ...RECOMMENDED_WEIGHTS }
  const raw = { skills: input.skills, experience: input.experience ?? 0, education: input.education ?? 0, text: input.text }
  const values = PART_KEYS.map((k) => Number(raw[k]))
  if (!values.every((n) => Number.isFinite(n) && n >= 0 && n <= 1)) return null
  const total = values.reduce((a, b) => a + b, 0)
  if (total === 0) return null
  return Object.fromEntries(PART_KEYS.map((k, i) => [k, Math.round((values[i] / total) * 10000) / 10000]))
}

// Weights as stored on a job, with the two newer keys defaulting to 0 for jobs created before they existed.
export const jobWeights = (job) => ({
  skills: job.scoringWeights?.skills ?? 0,
  experience: job.scoringWeights?.experience ?? 0,
  education: job.scoringWeights?.education ?? 0,
  text: job.scoringWeights?.text ?? 0,
})

// min(candidate years / required years, 1) x 100. Null when the job sets no minimum. A resume with no experience found scores 0.
export function experienceScore(minYears, years) {
  if (!minYears) return null
  if (years == null) return 0
  return Math.round(Math.min(years / minYears, 1) * 100)
}

// Tier comparison: meeting or beating the minimum is 100; below it is the candidate's tier as a share of the required tier
// (a bachelor's against a master's requirement is 67). Null when the job sets no minimum. No degree found scores 0.
export function educationScore(minLevel, highest) {
  if (!minLevel || minLevel === 'none') return null
  if (!highest) return 0
  const have = LEVEL_RANK[highest] ?? 0
  const need = LEVEL_RANK[minLevel]
  return have >= need ? 100 : Math.round((have / need) * 100)
}

// Weighted total over the parts that apply to this job. A part is not applicable when its score is null (the job sets no
// minimum for it); its weight is shared out among the others in proportion, so the total always stays on a 0-100 scale.
export function combine(weights, parts) {
  const applicable = PART_KEYS.filter((k) => parts[k] !== null && parts[k] !== undefined)
  const sum = applicable.reduce((a, k) => a + (weights[k] ?? 0), 0)
  const effective = {}
  for (const k of applicable) effective[k] = sum > 0 ? (weights[k] ?? 0) / sum : 1 / applicable.length
  const overall = Math.round(applicable.reduce((a, k) => a + effective[k] * parts[k], 0))
  return { overall, effective }
}

// True when at least one part that applies to this job has weight, so the total means something.
export function weightsUsable(job, weights) {
  return weights.skills + weights.text > 0 || (!!job.minExperienceYears && weights.experience > 0) || (job.minEducationLevel && job.minEducationLevel !== 'none' && weights.education > 0)
}

export function partsFor(job, resume, score) {
  return {
    skills: score.skillScore,
    experience: experienceScore(job.minExperienceYears, resume.totalExperienceYears),
    education: educationScore(job.minEducationLevel, resume.highestEducation),
    text: score.textScore,
  }
}

// Recomputes the total of every scored resume in a job from stored sub-scores. No ML call, so it is instant.
// Decisions (shortlisted / rejected) are untouched. Returns how many scores were updated.
export async function recomputeJobScores(job, weights = jobWeights(job)) {
  const resumes = await Resume.find({ jobId: job._id }).select('totalExperienceYears highestEducation').lean()
  const byId = new Map(resumes.map((r) => [String(r._id), r]))
  const scores = await Score.find({ jobId: job._id }).select('resumeId skillScore textScore').lean()
  const ops = []
  for (const s of scores) {
    const resume = byId.get(String(s.resumeId))
    if (!resume) continue
    const parts = partsFor(job, resume, s)
    const { overall } = combine(weights, parts)
    ops.push({
      updateOne: {
        filter: { _id: s._id },
        update: { $set: { overallScore: overall, experienceScore: parts.experience, educationScore: parts.education, weightsUsed: weights } },
      },
    })
  }
  if (ops.length) await Score.bulkWrite(ops)
  return ops.length
}

// Scores saved before experience and education existed have no such fields. Fill them in once, without touching the totals of
// jobs whose weights give those parts nothing.
export async function backfillScoreParts(Job) {
  const missing = await Score.distinct('jobId', { experienceScore: { $exists: false } })
  let updated = 0
  for (const jobId of missing) {
    const job = await Job.findById(jobId)
    if (job) updated += await recomputeJobScores(job)
  }
  return updated
}
