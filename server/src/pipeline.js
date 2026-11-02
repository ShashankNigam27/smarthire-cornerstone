import fs from 'node:fs/promises'
import { Job, Resume, Score } from './models.js'
import { logAudit } from './audit.js'
import { combine, educationScore, experienceScore, jobWeights } from './scoring.js'

const ML_URL = process.env.ML_SERVICE_URL || 'http://localhost:8000'
const CONCURRENCY = 2
const ENGINE = 'tfidf+skill-gazetteer'
const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }

const queue = []
let running = 0

// The scoring service loads its semantic model in the background. On the very first run that includes a download, so
// resumes wait here until it says it is ready (or has given up), which keeps every resume in a job scored the same way.
async function waitForSemanticModel(maxMs = 180_000) {
  const until = Date.now() + maxMs
  while (Date.now() < until) {
    try {
      const health = await (await fetch(`${ML_URL}/health`, { signal: AbortSignal.timeout(5_000) })).json()
      if (health.semantic !== 'loading') return
    } catch {
      return // not reachable: the scoring call reports that properly
    }
    await new Promise((r) => setTimeout(r, 1_500))
  }
}

// `trigger` says why the resume is being (re)scored: 'upload', 'job_edit', 'restart' or 'refresh'. It goes into the audit log.
export function enqueue(resumeId, trigger = 'upload') {
  queue.push({ id: String(resumeId), trigger })
  pump()
}

function pump() {
  while (running < CONCURRENCY && queue.length > 0) {
    const { id, trigger } = queue.shift()
    running += 1
    processResume(id, trigger)
      .catch((err) => console.error(`[pipeline] resume ${id} crashed:`, err))
      .finally(() => {
        running -= 1
        pump()
      })
  }
}

async function processResume(resumeId, trigger) {
  const resume = await Resume.findById(resumeId)
  if (!resume) return
  const job = await Job.findById(resume.jobId)
  if (!job) return

  const startedAt = Date.now()
  const blind = job.blindScreeningEnabled
  // In blind jobs the audit log never stores the file name, so an admin reviewing it cannot see identities.
  const base = { jobTitle: job.title, trigger, blind, resumeLabel: blind ? null : resume.fileName, engine: ENGINE }

  const previousStatus = resume.parseStatus
  resume.parseStatus = 'parsing'
  await resume.save()

  try {
    await waitForSemanticModel()
    const form = new FormData()
    // In blind mode the real filename is never sent to the scoring service.
    const kind = resume.fileType === 'docx' ? 'docx' : 'pdf'
    form.append('file', new Blob([await fs.readFile(resume.fileUrl)], { type: MIME[kind] }), blind ? `resume.${kind}` : resume.fileName)
    form.append('blind', String(blind))
    form.append('jd_text', job.description)
    form.append('required_skills', JSON.stringify(job.requiredSkills))
    // The scorer's own total covers only what it reads (skills and text); the final total is combined in scoring.js.
    form.append('weights', JSON.stringify({ skills: job.scoringWeights.skills, text: job.scoringWeights.text }))

    const res = await fetch(`${ML_URL}/analyze`, { method: 'POST', body: form, signal: AbortSignal.timeout(60_000) })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.detail || `ML service returned ${res.status}`)

    resume.candidateName = body.candidate_name
    resume.skills = body.skills
    resume.experience = body.experience
    resume.education = body.education
    resume.rawText = body.raw_text
    resume.fileType = body.file_type === 'docx' ? 'docx' : 'pdf'
    resume.ocrUsed = Boolean(body.ocr_used)
    resume.parseConfidence = body.parse_confidence ?? null
    resume.parseWarnings = body.warnings ?? []
    resume.contact = body.contact ?? { email: null, phone: null, links: [] }
    resume.experienceDetails = body.experience_details ?? []
    resume.totalExperienceYears = body.total_experience_years ?? null
    resume.experienceSource = body.experience_source ?? null
    resume.educationDetails = body.education_details ?? []
    resume.highestEducation = body.highest_education ?? null
    resume.certifications = body.certifications ?? []
    resume.identity = {
      detected: [...body.identity.detected, 'filename'],
      excluded: [...body.identity.excluded, ...(blind ? ['filename'] : [])],
    }
    resume.institutions = body.institutions ?? []
    // The scorer returns the parts that come from reading the resume (skills, text). Experience and education come from the
    // fields just parsed and the job's minimums, and the total is worked out here so there is one formula everywhere.
    const weights = jobWeights(job)
    const parts = {
      skills: body.skill_score,
      experience: experienceScore(job.minExperienceYears, resume.totalExperienceYears),
      education: educationScore(job.minEducationLevel, resume.highestEducation),
      text: body.text_score,
    }
    const { overall, effective } = combine(weights, parts)
    await Score.findOneAndUpdate(
      { resumeId: resume._id },
      {
        jobId: job._id,
        resumeId: resume._id,
        overallScore: overall,
        skillScore: body.skill_score,
        textScore: body.text_score,
        lexicalScore: body.lexical_score ?? null,
        semanticScore: body.semantic_score ?? null,
        experienceScore: parts.experience,
        educationScore: parts.education,
        weightsUsed: weights,
        matchedSkills: body.matched_skills,
        missingSkills: body.missing_skills,
        summary: body.summary,
      },
      { upsert: true, returnDocument: 'after' },
    )

    // Parsed is only set once the score exists, so a parsed resume is always visible in the ranking.
    resume.parseStatus = 'parsed'
    resume.parseError = undefined
    await resume.save()

    await logAudit({
      actorId: job.createdBy,
      action: 'score_computed',
      jobId: job._id,
      resumeId: resume._id,
      metadata: {
        ...base,
        overallScore: overall,
        skillScore: body.skill_score,
        textScore: body.text_score,
        lexicalScore: body.lexical_score ?? null,
        semanticScore: body.semantic_score ?? null,
        experienceScore: parts.experience,
        educationScore: parts.education,
        weights,
        // The parts that counted and the share each had (weights of parts this job does not use are shared out among the rest).
        parts: Object.entries(effective).map(([key, weight]) => ({ key, score: parts[key], weight: Math.round(weight * 10000) / 10000 })),
        requiredSkills: job.requiredSkills,
        matchedSkills: body.matched_skills,
        missingSkills: body.missing_skills,
        identityFieldsRemoved: blind ? resume.identity.excluded : [],
        fileType: resume.fileType,
        ocrUsed: resume.ocrUsed,
        parseConfidence: resume.parseConfidence,
        durationMs: Date.now() - startedAt,
      },
    })
  } catch (err) {
    const message = err.cause?.code === 'ECONNREFUSED' ? 'The analysis service is not running.' : err.message
    if (trigger === 'refresh') {
      // A refresh of an already scored resume must never cost the recruiter their score or decision, so it is retried at the next start.
      resume.parseStatus = previousStatus
      await resume.save()
      await logAudit({ actorId: job.createdBy, action: 'score_failed', jobId: job._id, resumeId: resume._id, metadata: { ...base, error: message, durationMs: Date.now() - startedAt } })
      return
    }
    await Score.deleteOne({ resumeId: resume._id })
    resume.parseStatus = 'failed'
    resume.parseError = message
    await resume.save()

    await logAudit({
      actorId: job.createdBy,
      action: 'score_failed',
      jobId: job._id,
      resumeId: resume._id,
      metadata: { ...base, error: message, durationMs: Date.now() - startedAt },
    })
  }
}

// After a restart, anything left mid-flight goes back in the queue.
export async function requeueUnfinished() {
  const stuck = await Resume.find({ parseStatus: { $in: ['pending', 'parsing'] } }).select('_id')
  stuck.forEach((r) => enqueue(r._id, 'restart'))

  // Resumes in blind jobs that were scored before gender, age and school redaction existed are scored again so the
  // scoring text and the stored fields follow the current rules.
  const blindJobs = await Job.find({ blindScreeningEnabled: true }).select('_id')
  const outdated = await Resume.find({ jobId: { $in: blindJobs.map((j) => j._id) }, parseStatus: 'parsed', institutions: { $exists: false } }).select('_id')
  outdated.forEach((r) => enqueue(r._id, 'refresh'))
}
