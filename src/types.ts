export interface User {
  id: string
  name: string
  email: string
  role: UserRole
}

export type UserRole = 'recruiter' | 'admin'

export interface AdminUser {
  id: string
  name: string
  email: string
  role: UserRole
  isActive: boolean
  createdAt: string
}

export type EducationLevel = 'none' | 'diploma' | 'bachelor' | 'master' | 'phd'

export const EDUCATION_LEVELS: { value: EducationLevel; label: string }[] = [
  { value: 'none', label: 'No minimum' },
  { value: 'diploma', label: 'Diploma' },
  { value: 'bachelor', label: "Bachelor's degree" },
  { value: 'master', label: "Master's degree" },
  { value: 'phd', label: 'PhD' },
]

export const educationLabel = (level: string | null | undefined) => EDUCATION_LEVELS.find((l) => l.value === level)?.label ?? null

const LEVEL_RANK: Record<EducationLevel, number> = { none: 0, diploma: 1, bachelor: 2, master: 3, phd: 4 }

export type Fit = { state: 'met' | 'short' | 'unknown' | 'none'; text: string }

// Compares a candidate with the job's minimums. This is shown to the recruiter; it is not part of the score.
export function experienceFit(job: Pick<Job, 'minExperienceYears'>, years: number | null): Fit {
  const min = job.minExperienceYears ?? 0
  if (!min) return { state: 'none', text: 'No minimum set' }
  if (years === null) return { state: 'unknown', text: `Needs ${min}+ years, none found in the resume` }
  return years >= min
    ? { state: 'met', text: `${years} yrs, meets the ${min}+ year minimum` }
    : { state: 'short', text: `${years} yrs, below the ${min}+ year minimum` }
}

export function educationFit(job: Pick<Job, 'minEducationLevel'>, highest: EducationLevel | null): Fit {
  const min = job.minEducationLevel ?? 'none'
  if (min === 'none') return { state: 'none', text: 'No minimum set' }
  if (!highest) return { state: 'unknown', text: `Needs ${educationLabel(min)}, no degree found in the resume` }
  return LEVEL_RANK[highest] >= LEVEL_RANK[min]
    ? { state: 'met', text: `${educationLabel(highest)}, meets the minimum` }
    : { state: 'short', text: `${educationLabel(highest)}, below the ${educationLabel(min)} minimum` }
}

export const levelAtLeast = (level: EducationLevel | null, min: EducationLevel) => level !== null && LEVEL_RANK[level] >= LEVEL_RANK[min]

const yearsText = (n: number) => `${Math.round(n * 10) / 10} year${n === 1 ? '' : 's'}`

// One plain sentence on where a candidate falls short of, or meets, the job's minimums. Empty when the job sets none.
export function requirementSentence(
  job: Pick<Job, 'minExperienceYears' | 'minEducationLevel'>,
  c: { totalExperienceYears: number | null; highestEducation: EducationLevel | null },
): string {
  const parts: string[] = []
  const minYears = job.minExperienceYears ?? 0
  if (minYears) {
    if (c.totalExperienceYears === null) parts.push(`no experience found against the ${yearsText(minYears)} required`)
    else if (c.totalExperienceYears >= minYears) parts.push(`meets the ${yearsText(minYears)} experience requirement`)
    else parts.push(`${yearsText(minYears - c.totalExperienceYears)} short of the ${yearsText(minYears)} experience requirement`)
  }
  const minLevel = job.minEducationLevel ?? 'none'
  if (minLevel !== 'none') {
    if (!c.highestEducation) parts.push(`no degree found against the ${educationLabel(minLevel)} required`)
    else if (levelAtLeast(c.highestEducation, minLevel)) parts.push(`meets the ${educationLabel(minLevel)} requirement`)
    else parts.push(`${educationLabel(c.highestEducation)} is below the ${educationLabel(minLevel)} required`)
  }
  return parts.length ? `${parts[0][0].toUpperCase()}${parts[0].slice(1)}${parts.length > 1 ? `; ${parts.slice(1).join('; ')}` : ''}.` : ''
}

// Short human-readable requirement lines for a job, e.g. ["Analytics", "3+ years of experience", "Bachelor's degree or higher"].
export function requirementLines(job: Pick<Job, 'department' | 'minExperienceYears' | 'minEducationLevel' | 'educationRequirement'>): string[] {
  const lines: string[] = []
  if (job.department) lines.push(job.department)
  if (job.minExperienceYears) lines.push(`${job.minExperienceYears}+ years of experience`)
  if (job.minEducationLevel && job.minEducationLevel !== 'none') lines.push(`${educationLabel(job.minEducationLevel)} or higher`)
  return lines
}

// The four parts of the score and their weights (fractions that sum to 1). Jobs made before experience and education
// counted come back with those two at 0.
export interface Weights {
  skills: number
  experience: number
  education: number
  text: number
}

export interface Job {
  _id: string
  title: string
  description: string
  department?: string
  minExperienceYears?: number
  minEducationLevel?: EducationLevel
  educationRequirement?: string
  requiredSkills: string[]
  scoringWeights: Weights
  blindScreeningEnabled: boolean
  status: 'open' | 'closed'
  createdAt: string
  resumeCount?: number
  scoredCount?: number
}

export type ScoreStatus = "pending" | "shortlisted" | "rejected" | "under_review"

export interface JobStats {
  totalJobs: number
  totalResumes: number
  processedResumes: number
  averageScore: number | null
}

export interface ExperienceEntry {
  title: string | null
  company: string | null
  start: string
  end: string
  durationMonths: number
}

export interface EducationEntry {
  text: string
  degree: string | null
  level: EducationLevel | null
  field: string | null
  institution: string | null
  year: number | null
}

export interface ContactInfo {
  email: string | null
  phone: string | null
  links: string[]
}

export interface ExtractedRequirements {
  skills: string[]
  minExperienceYears: number | null
  minEducationLevel: EducationLevel
  educationRequirement: string
}

export interface UploadedResumeStatus {
  id: string
  parseStatus: 'pending' | 'parsing' | 'parsed' | 'failed'
  error: string | null
  ocrUsed: boolean
  warnings: number
}

export interface RankedCandidate {
  rank: number
  scoreId: string
  status: ScoreStatus
  resumeId: string
  fileName: string
  candidateName: string
  overallScore: number
  skillScore: number
  textScore: number
  // text = 0.4 x lexical (TF-IDF) + 0.6 x semantic (SBERT); semantic is null when the model was not available.
  lexicalScore: number | null
  semanticScore: number | null
  // null: the job sets no minimum for it, so it is left out of the total.
  experienceScore: number | null
  educationScore: number | null
  matchedSkills: string[]
  missingSkills: string[]
  skills: string[]
  education: string[]
  experience: string[]
  summary: string
  fileType: 'pdf' | 'docx'
  ocrUsed: boolean
  parseConfidence: number | null
  warnings: string[]
  experienceDetails: ExperienceEntry[]
  totalExperienceYears: number | null
  experienceSource: string | null
  educationDetails: EducationEntry[]
  highestEducation: EducationLevel | null
  certifications: string[]
  contact: ContactInfo | null
}

export interface ProcessingResume {
  resumeId: string
  fileName: string
  parseStatus: 'pending' | 'parsing' | 'failed'
  error?: string
}

export interface Ranking {
  job: Job
  candidates: RankedCandidate[]
  processing: ProcessingResume[]
  // Paging (the server filters, sorts and cuts the list): how many match, which page this is, how many pages, and how many
  // candidates sit under each decision tab across the whole job.
  total: number
  page: number
  pages: number
  limit: number
  counts: { all: number; shortlisted: number; under_review: number; rejected: number }
}

// What the ranking endpoint can be asked for. With no limit, every matching candidate comes back.
export interface RankingQuery {
  page?: number
  limit?: number
  sort?: 'score-desc' | 'score-asc' | 'name' | 'skills'
  status?: 'all' | 'pending' | 'shortlisted' | 'under_review' | 'rejected'
  q?: string
  skill?: string
  minScore?: string
  maxScore?: string
  minYears?: string
  maxYears?: string
  minEdu?: EducationLevel | ''
  ids?: string[]
}

export interface Analytics {
  job: { _id: string; title: string }
  funnel: { uploaded: number; parsed: number; scored: number; shortlisted: number; failed: number }
  scoreDistribution: { label: string; count: number }[]
  skillFrequency: { skill: string; count: number; percent: number }[]
  scoredCount: number
  minScoredForCharts: number
}

export interface FairnessScore {
  blindScreeningEnabled: boolean
  resumesChecked: number
  fieldsDetected: number
  fieldsExcluded: number
  percentExcluded: number | null
  byField: Record<string, { detected: number; excluded: number }>
  coveredFields: string[]
}

export interface AuditEntry {
  id: string
  action: string
  createdAt: string
  actor: { id: string; name: string; email: string } | null
  jobId: string | null
  resumeId: string | null
  metadata: Record<string, any>
}

export interface AuditPage {
  logs: AuditEntry[]
  total: number
  page: number
  pages: number
  limit: number
  actions: string[]
}

export interface AdminStats {
  users: { total: number; admins: number; recruiters: number; active: number; deactivated: number }
  jobs: { total: number; blindScreening: number }
  resumes: { total: number; parsed: number; pending: number; failed: number }
  scores: { total: number; averageScore: number | null; shortlisted: number; rejected: number; underReview: number }
  processing: { scoringRuns: number; failedRuns: number; failureRate: number | null; averageMs: number | null; slowestMs: number | null }
  daily: { date: string; uploads: number; scoringRuns: number }[]
  topRecruiters: { id: string; name: string; email: string; isActive: boolean; jobs: number; resumes: number }[]
}

// The AI part of the question mark (written by a local language model, or by a plain fallback when none is running).
export interface AiExplanation {
  fit: 'Strong fit' | 'Possible fit' | 'Weak fit'
  summary: string
  strengths: string[]
  concerns: string[]
  source: 'model' | 'template'
  model?: string | null
  reason?: string | null
  durationMs?: number | null
  generatedAt?: string
}

export interface AiQuestions {
  items: { category: string; text: string }[]
  source: 'model' | 'template'
  model?: string | null
  reason?: string | null
  durationMs?: number | null
  generatedAt?: string
}

export interface AiStatus {
  provider: string
  model: string | null
  ready: boolean
  reason?: string
}
