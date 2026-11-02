import path from 'node:path'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import crypto from 'node:crypto'
import { Router } from 'express'
import bcrypt from 'bcryptjs'
import multer from 'multer'
import mongoose from 'mongoose'
import { Job, Resume, Score, User } from './models.js'
import { publicUser, requireAuth, requireRecruiter, signToken } from './auth.js'
import { enqueue } from './pipeline.js'
import { logAudit } from './audit.js'
import { jobWeights, parseWeights, recomputeJobScores, weightsUsable } from './scoring.js'
import { applyQuery, parseQuery, statusCounts } from './rankingQuery.js'

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads')
fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const MAX_FILES_PER_UPLOAD = 200
const MAX_FILE_BYTES = 10 * 1024 * 1024
const extensionOf = (name) => path.extname(name).toLowerCase()

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    // The stored name is a random UUID plus a whitelisted extension, so an uploaded name can never escape the folder.
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${extensionOf(file.originalname) === '.docx' ? '.docx' : '.pdf'}`),
  }),
  limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES_PER_UPLOAD },
  fileFilter: (_req, file, cb) => {
    const ok = ['.pdf', '.docx'].includes(extensionOf(file.originalname))
    const err = new Error(`${file.originalname} is not a PDF or Word (.docx) file.`)
    err.code = 'BAD_FILE_TYPE'
    cb(ok ? null : err, ok)
  },
})

const MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }
const LEVELS = ['none', 'diploma', 'bachelor', 'master', 'phd']

const MASKED_SCHOOL = 'accredited institution'
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Replaces a resume's school names in any text. Uses the names the scoring service found plus the parsed education
// entries, so resumes scored before school redaction existed are still covered.
function schoolMasker(resume) {
  const names = [...new Set([...(resume.institutions ?? []), ...(resume.educationDetails ?? []).map((e) => e.institution)].filter((n) => typeof n === 'string' && n.trim().length >= 3))]
    .map((n) => n.trim())
    .sort((a, b) => b.length - a.length)
  if (!names.length) return (x) => x
  const pattern = new RegExp(`(?<!\\w)(?:${names.map((n) => escapeRegExp(n).replace(/\s+/g, '\\s+')).join('|')})(?!\\w)`, 'gi')
  return (x) => (typeof x === 'string' ? x.replace(pattern, MASKED_SCHOOL) : x)
}

// Department, minimum experience and minimum education, validated the same way on create and edit.
function parseRequirements(body) {
  const department = String(body.department ?? '').trim()
  const educationRequirement = String(body.educationRequirement ?? '').trim()
  const minExperienceYears = body.minExperienceYears === undefined || body.minExperienceYears === '' ? 0 : Number(body.minExperienceYears)
  const minEducationLevel = body.minEducationLevel ?? 'none'
  if (department.length > 100) return { error: 'Department must be 100 characters or fewer.' }
  if (educationRequirement.length > 200) return { error: 'Education details must be 200 characters or fewer.' }
  if (!Number.isFinite(minExperienceYears) || minExperienceYears < 0 || minExperienceYears > 50) return { error: 'Minimum experience must be a number from 0 to 50 years.' }
  if (!LEVELS.includes(minEducationLevel)) return { error: 'Minimum education must be none, diploma, bachelor, master or phd.' }
  return { value: { department, educationRequirement, minExperienceYears, minEducationLevel } }
}

const router = Router()

// something@something.tld with no spaces; the front end checks the same rule before it sends anything.
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const removeFile = (p) => fsp.unlink(p).catch((e) => (e.code === 'ENOENT' ? undefined : Promise.reject(e)))
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// ---------- Auth ----------
router.post(
  '/auth/signup',
  wrap(async (req, res) => {
    const { name, email, password } = req.body
    if ([name, email, password].some((v) => typeof v !== 'string') || !name.trim() || !email.trim() || !password) return res.status(400).json({ error: 'Name, email and password are required.' })
    if (!EMAIL_FORMAT.test(email.trim())) return res.status(400).json({ error: 'Enter a valid email address, like name@example.com.' })
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' })
    if (await User.findOne({ email: email.toLowerCase().trim() })) return res.status(409).json({ error: 'An account with that email already exists.' })
    // The role is never read from the request: public signup can only create recruiters.
    // Admins are created with the create-admin script.
    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      role: 'recruiter',
    })
    await logAudit({ actorId: user._id, action: 'user_signup', metadata: { email: user.email, role: user.role } })
    res.status(201).json({ token: signToken(user), user: publicUser(user) })
  }),
)

router.post(
  '/auth/login',
  wrap(async (req, res) => {
    const { email, password } = req.body
    const user = email && (await User.findOne({ email: String(email).toLowerCase().trim() }))
    if (!user || !password || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Incorrect email or password.' })
    }
    // Checked after the password so the message does not reveal which emails exist.
    if (user.isActive === false) return res.status(403).json({ error: 'This account has been deactivated. Contact an administrator.' })
    res.json({ token: signToken(user), user: publicUser(user) })
  }),
)

router.get('/auth/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }))

// ---------- Jobs ----------
async function ownedJob(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ error: 'Job not found.' })
    return null
  }
  const job = await Job.findOne({ _id: req.params.id, createdBy: req.user._id })
  if (!job) res.status(404).json({ error: 'Job not found.' })
  return job
}

router.post(
  '/jobs',
  requireAuth,
  requireRecruiter,
  wrap(async (req, res) => {
    const { title, description, requiredSkills, scoringWeights, blindScreeningEnabled } = req.body
    if (!title?.trim() || !description?.trim()) return res.status(400).json({ error: 'Title and job description are required.' })
    const skills = [...new Set((requiredSkills || []).map((s) => String(s).trim()).filter(Boolean))]
    if (skills.length === 0) return res.status(400).json({ error: 'Add at least one required skill.' })
    const weights = parseWeights(scoringWeights)
    if (!weights) return res.status(400).json({ error: 'Scoring weights must be numbers between 0 and 1 and cannot all be zero.' })
    const requirements = parseRequirements(req.body)
    if (requirements.error) return res.status(400).json({ error: requirements.error })
    if (!weightsUsable(requirements.value, weights)) return res.status(400).json({ error: 'All the weight is on parts this job does not use. Give weight to skills or text, or set a minimum experience or education.' })
    const job = await Job.create({
      createdBy: req.user._id,
      title,
      description,
      requiredSkills: skills,
      scoringWeights: weights,
      ...requirements.value,
      blindScreeningEnabled: Boolean(blindScreeningEnabled),
    })
    await logAudit({
      actorId: req.user._id,
      action: 'job_created',
      jobId: job._id,
      metadata: {
        jobTitle: job.title,
        requiredSkills: job.requiredSkills,
        weights: job.scoringWeights,
        blind: job.blindScreeningEnabled,
        department: job.department,
        minExperienceYears: job.minExperienceYears,
        minEducationLevel: job.minEducationLevel,
      },
    })
    res.status(201).json({ job })
  }),
)

// Suggests skills, minimum experience and minimum education from a pasted description. Works before the job exists.
// The recruiter reviews and edits the suggestions, so a failure here never blocks creating a job.
router.post(
  '/jobs/extract-requirements',
  requireAuth,
  requireRecruiter,
  wrap(async (req, res) => {
    const description = String(req.body.description ?? '').trim()
    if (description.length < 20) return res.status(400).json({ error: 'Paste the job description first.' })
    let response
    try {
      response = await fetch(`${process.env.ML_SERVICE_URL || 'http://localhost:8000'}/parse-jd`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jd_text: description }),
        signal: AbortSignal.timeout(20_000),
      })
    } catch {
      return res.status(503).json({ error: 'The analysis service is not running. Enter the requirements by hand.' })
    }
    const body = await response.json().catch(() => ({}))
    if (!response.ok) return res.status(502).json({ error: body.detail || 'Could not read requirements from the description.' })
    res.json({
      skills: body.skills ?? [],
      minExperienceYears: body.min_experience_years ?? null,
      minEducationLevel: body.education_level ?? 'none',
      educationRequirement: body.education_text ?? '',
    })
  }),
)

router.get(
  '/jobs',
  requireAuth,
  wrap(async (req, res) => {
    const jobs = await Job.find({ createdBy: req.user._id }).sort({ createdAt: -1 }).lean()
    const ids = jobs.map((j) => j._id)
    const [resumeCounts, scoreCounts] = await Promise.all([
      Resume.aggregate([{ $match: { jobId: { $in: ids } } }, { $group: { _id: '$jobId', n: { $sum: 1 } } }]),
      Score.aggregate([{ $match: { jobId: { $in: ids } } }, { $group: { _id: '$jobId', n: { $sum: 1 } } }]),
    ])
    const r = Object.fromEntries(resumeCounts.map((c) => [String(c._id), c.n]))
    const s = Object.fromEntries(scoreCounts.map((c) => [String(c._id), c.n]))

    const [parsedResumes, avg] = await Promise.all([
      Resume.countDocuments({ jobId: { $in: ids }, parseStatus: 'parsed' }),
      Score.aggregate([{ $match: { jobId: { $in: ids } } }, { $group: { _id: null, avg: { $avg: '$overallScore' } } }]),
    ])
    const stats = {
      totalJobs: jobs.length,
      totalResumes: Object.values(r).reduce((a, b) => a + b, 0),
      processedResumes: parsedResumes,
      averageScore: avg.length ? Math.round(avg[0].avg) : null,
    }

    res.json({ jobs: jobs.map((j) => ({ ...j, scoringWeights: jobWeights(j), resumeCount: r[String(j._id)] || 0, scoredCount: s[String(j._id)] || 0 })), stats })
  }),
)

// Changing weights re-ranks instantly: every part's score is already stored per candidate, so only the weighted
// total is recomputed (no need to re-run the ML service).
router.patch(
  '/jobs/:id/weights',
  requireAuth,
  requireRecruiter,
  wrap(async (req, res) => {
    const job = await ownedJob(req, res)
    if (!job) return
    const weights = parseWeights(req.body ?? {})
    if (!weights) return res.status(400).json({ error: 'Weights must be numbers between 0 and 1 and cannot all be zero.' })
    if (!weightsUsable(job, weights)) return res.status(400).json({ error: 'All the weight is on parts this job does not use. Give weight to skills or text, or set a minimum experience or education.' })

    const previousWeights = jobWeights(job)
    // Scores first: if this step fails the job keeps its old weights, so the two never disagree.
    const recomputed = await recomputeJobScores(job, weights)
    job.scoringWeights = weights
    await job.save()
    // One entry per change (not one per candidate): it records the old and new weights and how many totals were recomputed.
    await logAudit({
      actorId: req.user._id,
      action: 'weights_changed',
      jobId: job._id,
      metadata: { jobTitle: job.title, from: previousWeights, to: weights, scoresRecomputed: recomputed },
    })
    res.json({ scoringWeights: job.scoringWeights })
  }),
)

// Editing the description, skills or blind setting changes what scoring sees, so every resume is re-scored.
// Decisions (shortlisted / rejected) are kept because scores are updated in place.
router.put(
  '/jobs/:id',
  requireAuth,
  requireRecruiter,
  wrap(async (req, res) => {
    const job = await ownedJob(req, res)
    if (!job) return
    const { title, description, requiredSkills, blindScreeningEnabled } = req.body
    if (!title?.trim() || !description?.trim()) return res.status(400).json({ error: 'Title and job description are required.' })
    const skills = [...new Set((requiredSkills || []).map((s) => String(s).trim()).filter(Boolean))]
    if (skills.length === 0) return res.status(400).json({ error: 'Add at least one required skill.' })

    // Fields left out of the request keep their current value.
    const requirements = parseRequirements({
      department: job.department,
      minExperienceYears: job.minExperienceYears,
      minEducationLevel: job.minEducationLevel,
      educationRequirement: job.educationRequirement,
      ...req.body,
    })
    if (requirements.error) return res.status(400).json({ error: requirements.error })
    if (!weightsUsable(requirements.value, jobWeights(job))) return res.status(400).json({ error: 'This job puts all its weight on experience or education, so a minimum for it is needed. Set a minimum, or change the weights first.' })

    const blind = Boolean(blindScreeningEnabled)
    const changed = []
    if (job.title !== title.trim()) changed.push('title')
    if (job.description !== description.trim()) changed.push('description')
    if (skills.join('|') !== job.requiredSkills.join('|')) changed.push('requiredSkills')
    if (job.blindScreeningEnabled !== blind) changed.push('blindScreening')
    for (const field of ['department', 'minExperienceYears', 'minEducationLevel', 'educationRequirement']) {
      if (job[field] !== requirements.value[field]) changed.push(field)
    }
    // The description, skills and blind setting change what the scorer reads, so those re-run the ML service. The minimum
    // experience and education only change the experience and education scores, which are worked out from stored fields,
    // so editing them recomputes the totals straight away without the ML service.
    const rescore = job.description !== description.trim() || job.blindScreeningEnabled !== blind || skills.join('|') !== job.requiredSkills.join('|')
    const requirementsChanged = job.minExperienceYears !== requirements.value.minExperienceYears || job.minEducationLevel !== requirements.value.minEducationLevel
    Object.assign(job, requirements.value)

    job.title = title.trim()
    job.description = description.trim()
    job.requiredSkills = skills
    job.blindScreeningEnabled = blind
    await job.save()

    let recomputed = 0
    if (requirementsChanged) {
      recomputed = await recomputeJobScores(job)
      await logAudit({
        actorId: req.user._id,
        action: 'scores_recomputed',
        jobId: job._id,
        metadata: { jobTitle: job.title, reason: 'requirements', minExperienceYears: job.minExperienceYears, minEducationLevel: job.minEducationLevel, weights: jobWeights(job), scoresRecomputed: recomputed },
      })
    }
    let rescoring = 0
    if (rescore) {
      const ids = (await Resume.find({ jobId: job._id, parseStatus: { $in: ['parsed', 'failed'] } }).select('_id')).map((x) => x._id)
      await Resume.updateMany({ _id: { $in: ids } }, { parseStatus: 'pending', $unset: { parseError: 1 } })
      ids.forEach((id) => enqueue(id, 'job_edit'))
      rescoring = ids.length
    }
    await logAudit({ actorId: req.user._id, action: 'job_updated', jobId: job._id, metadata: { jobTitle: job.title, changed, rescoring, blind: job.blindScreeningEnabled } })
    res.json({ job, rescoring, recomputed })
  }),
)

router.delete(
  '/jobs/:id',
  requireAuth,
  requireRecruiter,
  wrap(async (req, res) => {
    const job = await ownedJob(req, res)
    if (!job) return
    const resumes = await Resume.find({ jobId: job._id }).select('fileUrl')
    await Promise.all(resumes.map((r) => removeFile(r.fileUrl)))
    await Score.deleteMany({ jobId: job._id })
    await Resume.deleteMany({ jobId: job._id })
    await job.deleteOne()
    await logAudit({ actorId: req.user._id, action: 'job_deleted', jobId: job._id, metadata: { jobTitle: job.title, resumesRemoved: resumes.length, blind: job.blindScreeningEnabled } })
    res.json({ deleted: true, resumesRemoved: resumes.length })
  }),
)

router.get(
  '/jobs/:id',
  requireAuth,
  wrap(async (req, res) => {
    const job = await ownedJob(req, res)
    if (job) res.json({ job })
  }),
)

// ---------- Resumes ----------
router.post(
  '/jobs/:id/resumes',
  requireAuth,
  requireRecruiter,
  wrap(async (req, res, next) => {
    const job = await ownedJob(req, res)
    if (!job) return
    req.job = job
    next()
  }),
  upload.array('resumes', MAX_FILES_PER_UPLOAD),
  wrap(async (req, res) => {
    if (!req.files?.length) return res.status(400).json({ error: 'Choose at least one PDF or Word file.' })
    const docs = await Resume.insertMany(
      req.files.map((f) => ({
        jobId: req.job._id,
        ownerId: req.user._id,
        fileName: f.originalname,
        fileUrl: f.path,
        fileType: extensionOf(f.path) === '.docx' ? 'docx' : 'pdf',
      })),
    )
    docs.forEach((d) => enqueue(d._id, 'upload'))
    await logAudit({ actorId: req.user._id, action: 'resumes_uploaded', jobId: req.job._id, metadata: { jobTitle: req.job.title, count: docs.length, blind: req.job.blindScreeningEnabled } })
    // The ids come back in the same order as the files, so the page can show live progress per file.
    res.status(202).json({ uploaded: docs.length, resumes: docs.map((d) => ({ id: String(d._id) })) })
  }),
)

// Parse status for resumes of one of my jobs. File names are never returned, so this is safe in blind jobs.
router.get(
  '/jobs/:id/resumes',
  requireAuth,
  wrap(async (req, res) => {
    const job = await ownedJob(req, res)
    if (!job) return
    const filter = { jobId: job._id }
    if (req.query.ids) {
      const ids = String(req.query.ids).split(',').filter(Boolean)
      if (ids.length > 500 || !ids.every((x) => mongoose.isValidObjectId(x))) return res.status(400).json({ error: 'ids must be a list of up to 500 valid resume ids.' })
      filter._id = { $in: ids }
    }
    if (req.query.parseStatus) {
      if (!['pending', 'parsing', 'parsed', 'failed'].includes(req.query.parseStatus)) return res.status(400).json({ error: 'Unknown parseStatus.' })
      filter.parseStatus = req.query.parseStatus
    }
    const resumes = await Resume.find(filter).select('parseStatus parseError ocrUsed parseWarnings').lean()
    res.json({
      resumes: resumes.map((r) => ({ id: String(r._id), parseStatus: r.parseStatus, error: r.parseError ?? null, ocrUsed: Boolean(r.ocrUsed), warnings: r.parseWarnings?.length ?? 0 })),
    })
  }),
)

// ---------- Resume file ----------
router.delete(
  '/resumes/:id',
  requireAuth,
  requireRecruiter,
  wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Resume not found.' })
    const resume = await Resume.findById(req.params.id)
    const job = resume && (await Job.findOne({ _id: resume.jobId, createdBy: req.user._id }))
    if (!resume || !job) return res.status(404).json({ error: 'Resume not found.' })
    await removeFile(resume.fileUrl)
    await Score.deleteOne({ resumeId: resume._id })
    await resume.deleteOne()
    await logAudit({
      actorId: req.user._id,
      action: 'resume_deleted',
      jobId: job._id,
      resumeId: resume._id,
      metadata: { jobTitle: job.title, blind: job.blindScreeningEnabled, resumeLabel: job.blindScreeningEnabled ? null : resume.fileName },
    })
    res.json({ deleted: true })
  }),
)

router.get(
  '/resumes/:id/file',
  requireAuth,
  wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Resume not found.' })
    const resume = await Resume.findById(req.params.id)
    const job = resume && (await Job.findOne({ _id: resume.jobId, createdBy: req.user._id }))
    if (!resume || !job) return res.status(404).json({ error: 'Resume not found.' })

    // The PDF itself shows the candidate's name, so in blind mode it stays locked until they are shortlisted.
    if (job.blindScreeningEnabled) {
      const score = await Score.findOne({ resumeId: resume._id }).select('status')
      if (score?.status !== 'shortlisted') {
        return res.status(403).json({ error: 'Blind screening is on. The resume opens once this candidate is shortlisted.' })
      }
    }

    await logAudit({
      actorId: req.user._id,
      action: 'resume_viewed',
      jobId: job._id,
      resumeId: resume._id,
      metadata: { jobTitle: job.title, blind: job.blindScreeningEnabled, resumeLabel: job.blindScreeningEnabled ? null : resume.fileName },
    })
    // PDFs open in the browser; Word files cannot, so they are sent as a download.
    const type = resume.fileType === 'docx' ? 'docx' : 'pdf'
    res.setHeader('Content-Type', MIME[type])
    res.setHeader('Content-Disposition', `${type === 'pdf' ? 'inline' : 'attachment'}; filename="${job.blindScreeningEnabled ? `resume.${type}` : encodeURIComponent(resume.fileName)}"`)
    res.sendFile(path.resolve(resume.fileUrl), (err) => {
      if (err && !res.headersSent) res.status(404).json({ error: 'The uploaded file is no longer on the server.' })
    })
  }),
)

// ---------- Ranking ----------
router.get(
  '/jobs/:id/ranking',
  requireAuth,
  wrap(async (req, res) => {
    const job = await ownedJob(req, res)
    if (!job) return

    // Filtering, sorting and paging happen here (FR5). With no `limit` everything matching comes back, which is what compare, the
    // candidate page and the exports use; the ranking list asks for one page at a time.
    const parsed = parseQuery(req.query)
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    // Independent reads go together: each one is a round trip to the database. The résumé text stays in the database: everyone's
    // light fields are read to filter and sort, and the full résumé is read only for the candidates on the page.
    const [scores, pending] = await Promise.all([
      Score.find({ jobId: job._id }).select('-ai').lean(),
      Resume.find({ jobId: job._id, parseStatus: { $ne: 'parsed' } }).sort({ createdAt: 1 }).lean(),
    ])
    scores.sort((a, b) => b.overallScore - a.overallScore || (b.skillScore ?? 0) - (a.skillScore ?? 0))
    const lite = await Resume.find({ _id: { $in: scores.map((s) => s.resumeId) } })
      .select('candidateName fileName skills totalExperienceYears highestEducation')
      .lean()
    const liteById = new Map(lite.map((r) => [String(r._id), r]))

    const blind = job.blindScreeningEnabled
    const scoreByResume = new Map()
    const rows = []
    for (const s of scores) {
      const r = liteById.get(String(s.resumeId))
      if (!r) continue // the résumé was deleted
      const rank = rows.length + 1
      // In a blind job the name and file name used to search and sort are the masked ones, so neither can leak who someone is.
      const hidden = blind && s.status !== 'shortlisted'
      scoreByResume.set(String(r._id), s)
      rows.push({
        id: String(r._id),
        rank,
        name: hidden ? `Candidate #${rank}` : r.candidateName || 'Unnamed candidate',
        fileName: hidden ? '' : r.fileName,
        skills: r.skills ?? [],
        matched: s.matchedSkills ?? [],
        status: s.status,
        overall: s.overallScore,
        years: r.totalExperienceYears ?? null,
        education: r.highestEducation ?? null,
      })
    }
    const page = applyQuery(rows, parsed.value)
    const fullResumes = new Map((await Resume.find({ _id: { $in: page.items.map((c) => c.id) } }).lean()).map((r) => [String(r._id), r]))

    const candidates = page.items.map((row) => {
        const s = scoreByResume.get(row.id)
        const r = fullResumes.get(row.id)
        const rank = row.rank
        // School names identify a candidate, so in a blind job they stay hidden until the candidate is shortlisted.
        const hidden = blind && s.status !== 'shortlisted'
        const mask = hidden ? schoolMasker(r) : (x) => x
        return {
          rank,
          scoreId: String(s._id),
          status: s.status,
          resumeId: String(r._id),
          // Shortlisting is the moment a blind job reveals who the candidate is: name, file, contact and school together.
          fileName: hidden ? 'Hidden in blind screening' : r.fileName,
          candidateName: hidden ? `Candidate #${rank}` : r.candidateName || 'Unnamed candidate',
          overallScore: s.overallScore,
          skillScore: s.skillScore,
          textScore: s.textScore,
          lexicalScore: s.lexicalScore ?? null,
          semanticScore: s.semanticScore ?? null,
          experienceScore: s.experienceScore ?? null,
          educationScore: s.educationScore ?? null,
          matchedSkills: s.matchedSkills,
          missingSkills: s.missingSkills,
          skills: r.skills,
          education: r.education.map(mask),
          experience: r.experience.map(mask),
          summary: s.summary,
          fileType: r.fileType ?? 'pdf',
          ocrUsed: Boolean(r.ocrUsed),
          parseConfidence: r.parseConfidence ?? null,
          warnings: r.parseWarnings ?? [],
          experienceDetails: (r.experienceDetails ?? []).map((e) => ({ ...e, title: mask(e.title), company: mask(e.company) })),
          totalExperienceYears: r.totalExperienceYears ?? null,
          experienceSource: r.experienceSource ?? null,
          educationDetails: (r.educationDetails ?? []).map((e) => ({ ...e, text: mask(e.text), institution: mask(e.institution) })),
          highestEducation: r.highestEducation ?? null,
          certifications: r.certifications ?? [],
          // Contact details identify the candidate, so in a blind job they appear only once the candidate is shortlisted.
          contact: !blind || s.status === 'shortlisted' ? r.contact ?? null : null,
        }
      })

    const processing = pending.map((r) => ({
      resumeId: String(r._id),
      fileName: blind ? 'Resume' : r.fileName,
      parseStatus: r.parseStatus,
      error: r.parseError,
    }))

    res.json({ job, candidates, processing, total: page.total, page: page.page, pages: page.pages, limit: page.limit, counts: statusCounts(rows) })
  }),
)

// ---------- Analytics ----------
const MIN_SCORED_FOR_CHARTS = 3
const SCORE_BUCKETS = [
  { min: 0, max: 19, label: '0–19' },
  { min: 20, max: 39, label: '20–39' },
  { min: 40, max: 59, label: '40–59' },
  { min: 60, max: 79, label: '60–79' },
  { min: 80, max: 100, label: '80–100' },
]

router.get(
  '/jobs/:id/analytics',
  requireAuth,
  wrap(async (req, res) => {
    const job = await ownedJob(req, res)
    if (!job) return
    const jobId = job._id

    const [uploaded, parsed, failed, scored, shortlisted, bucketRows, skillRows] = await Promise.all([
      Resume.countDocuments({ jobId }),
      Resume.countDocuments({ jobId, parseStatus: 'parsed' }),
      Resume.countDocuments({ jobId, parseStatus: 'failed' }),
      Score.countDocuments({ jobId }),
      Score.countDocuments({ jobId, status: 'shortlisted' }),
      Score.aggregate([
        { $match: { jobId } },
        { $bucket: { groupBy: '$overallScore', boundaries: [0, 20, 40, 60, 80, 101], default: 'other', output: { count: { $sum: 1 } } } },
      ]),
      Score.aggregate([{ $match: { jobId } }, { $unwind: '$matchedSkills' }, { $group: { _id: '$matchedSkills', count: { $sum: 1 } } }]),
    ])

    const bucketCounts = Object.fromEntries(bucketRows.map((b) => [String(b._id), b.count]))
    const scoreDistribution = SCORE_BUCKETS.map((b) => ({ label: b.label, count: bucketCounts[String(b.min)] || 0 }))

    const skillCounts = Object.fromEntries(skillRows.map((s) => [s._id, s.count]))
    const skillFrequency = job.requiredSkills
      .map((skill) => ({ skill, count: skillCounts[skill] || 0, percent: scored ? Math.round(((skillCounts[skill] || 0) / scored) * 100) : 0 }))
      .sort((a, b) => b.count - a.count || a.skill.localeCompare(b.skill))

    res.json({
      job: { _id: String(job._id), title: job.title },
      funnel: { uploaded, parsed, scored, shortlisted, failed },
      scoreDistribution,
      skillFrequency,
      scoredCount: scored,
      minScoredForCharts: MIN_SCORED_FOR_CHARTS,
    })
  }),
)

// ---------- Fairness (screening-process indicator) ----------
// Not a bias audit: no protected attributes are collected. It reports how many identity fields the
// parser detected in this job's resumes and how many were verifiably removed before scoring.
const IDENTITY_FIELDS = ['name', 'email', 'phone', 'filename', 'photo', 'gender', 'age', 'institution']

router.get(
  '/jobs/:id/fairness-score',
  requireAuth,
  wrap(async (req, res) => {
    const job = await ownedJob(req, res)
    if (!job) return

    const resumes = await Resume.find({ jobId: job._id, parseStatus: 'parsed', 'identity.detected': { $exists: true } }).select('identity').lean()
    const byField = Object.fromEntries(IDENTITY_FIELDS.map((f) => [f, { detected: 0, excluded: 0 }]))
    for (const r of resumes) {
      for (const f of r.identity.detected) if (byField[f]) byField[f].detected += 1
      for (const f of r.identity.excluded) if (byField[f]) byField[f].excluded += 1
    }
    const fieldsDetected = Object.values(byField).reduce((a, b) => a + b.detected, 0)
    const fieldsExcluded = Object.values(byField).reduce((a, b) => a + b.excluded, 0)

    res.json({
      blindScreeningEnabled: job.blindScreeningEnabled,
      resumesChecked: resumes.length,
      fieldsDetected,
      fieldsExcluded,
      percentExcluded: fieldsDetected ? Math.round((fieldsExcluded / fieldsDetected) * 100) : null,
      byField,
      coveredFields: IDENTITY_FIELDS,
    })
  }),
)

// ---------- Shortlisting ----------
const SETTABLE_STATUSES = ['shortlisted', 'rejected', 'under_review', 'pending']

router.patch(
  '/scores/:id/status',
  requireAuth,
  requireRecruiter,
  wrap(async (req, res) => {
    const { status } = req.body
    if (!SETTABLE_STATUSES.includes(status)) return res.status(400).json({ error: 'Status must be shortlisted, rejected or under_review.' })
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Candidate not found.' })

    const score = await Score.findById(req.params.id)
    const job = score && (await Job.findOne({ _id: score.jobId, createdBy: req.user._id }))
    if (!score || !job) return res.status(404).json({ error: 'Candidate not found.' })

    const previousStatus = score.status
    score.status = status
    await score.save()
    // In a blind job, shortlisting is the moment the candidate's identity becomes viewable, so it is recorded.
    await logAudit({
      actorId: req.user._id,
      action: 'candidate_status_changed',
      jobId: job._id,
      resumeId: score.resumeId,
      metadata: { jobTitle: job.title, from: previousStatus, to: status, blind: job.blindScreeningEnabled, identityRevealed: job.blindScreeningEnabled && status === 'shortlisted' },
    })
    res.json({ score: { _id: String(score._id), status: score.status } })
  }),
)

export default router
