import { Router } from 'express'
import mongoose from 'mongoose'
import { AuditLog, Job, Resume, Score, User } from './models.js'
import { requireAuth, requireRole } from './auth.js'
import { ACTIONS, logAudit } from './audit.js'

const router = Router()
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// Every route here needs a logged-in admin.
router.use(requireAuth, requireRole('admin'))

const ROLES = ['admin', 'recruiter']
const adminView = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, isActive: u.isActive !== false, createdAt: u.createdAt })

router.get(
  '/users',
  wrap(async (_req, res) => {
    const users = await User.find().select('-passwordHash').sort({ createdAt: -1 })
    res.json({ users: users.map(adminView) })
  }),
)

router.patch(
  '/users/:id',
  wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'User not found.' })

    // Only these two fields can be changed here. Anything else in the body is ignored.
    const { role, isActive } = req.body
    if (role === undefined && isActive === undefined) return res.status(400).json({ error: 'Nothing to change.' })
    if (role !== undefined && !ROLES.includes(role)) return res.status(400).json({ error: 'Role must be admin or recruiter.' })
    if (isActive !== undefined && typeof isActive !== 'boolean') return res.status(400).json({ error: 'isActive must be true or false.' })

    const target = await User.findById(req.params.id)
    if (!target) return res.status(404).json({ error: 'User not found.' })

    const nextRole = role ?? target.role
    const nextActive = isActive ?? target.isActive !== false
    if (nextRole === target.role && nextActive === (target.isActive !== false)) return res.json({ user: adminView(target) })

    // An admin cannot change their own role or status. This is what keeps at least one active admin:
    // whoever makes a change is themselves an active admin, and that person is never the target.
    // (Two admins demoting each other at the exact same moment would need a transaction; if it ever
    // happens, `npm run create-admin` restores access.)
    if (String(target._id) === String(req.user._id)) {
      return res.status(409).json({ error: 'You cannot change your own role or deactivate your own account.' })
    }

    const previous = { role: target.role, isActive: target.isActive !== false }
    target.role = nextRole
    target.isActive = nextActive
    await target.save()

    const who = { targetUserId: String(target._id), targetEmail: target.email }
    if (previous.role !== nextRole) await logAudit({ actorId: req.user._id, action: 'user_role_changed', metadata: { ...who, from: previous.role, to: nextRole } })
    if (previous.isActive !== nextActive) await logAudit({ actorId: req.user._id, action: nextActive ? 'user_reactivated' : 'user_deactivated', metadata: who })
    res.json({ user: adminView(target) })
  }),
)

// ---------- Audit log ----------
const MAX_PAGE_SIZE = 100
const DAY_MS = 24 * 60 * 60 * 1000

// "2026-10-22" means the whole day, in UTC. A full timestamp is used as given.
function parseDateParam(value, isEnd) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(value)) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return isEnd && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(d.getTime() + DAY_MS) : d
}

router.get(
  '/audit-logs',
  wrap(async (req, res) => {
    const { action, jobId, actorId, from, to } = req.query
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1)
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, Number.parseInt(req.query.limit, 10) || 25))

    const filter = {}
    if (action) {
      if (!ACTIONS.includes(action)) return res.status(400).json({ error: 'Unknown action.' })
      filter.action = action
    }
    if (jobId) {
      if (!mongoose.isValidObjectId(jobId)) return res.status(400).json({ error: 'jobId is not valid.' })
      filter.jobId = jobId
    }
    if (actorId) {
      if (!mongoose.isValidObjectId(actorId)) return res.status(400).json({ error: 'actorId is not valid.' })
      filter.actorId = actorId
    }
    if (from || to) {
      filter.createdAt = {}
      if (from) {
        const d = parseDateParam(String(from), false)
        if (!d) return res.status(400).json({ error: 'from must be a date like 2026-10-22.' })
        filter.createdAt.$gte = d
      }
      if (to) {
        const d = parseDateParam(String(to), true)
        if (!d) return res.status(400).json({ error: 'to must be a date like 2026-10-22.' })
        filter.createdAt.$lt = d
      }
    }

    const [total, logs] = await Promise.all([
      AuditLog.countDocuments(filter),
      AuditLog.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('actorId', 'name email')
        .lean(),
    ])

    res.json({
      logs: logs.map((l) => ({
        id: String(l._id),
        action: l.action,
        createdAt: l.createdAt,
        actor: l.actorId ? { id: String(l.actorId._id), name: l.actorId.name, email: l.actorId.email } : null,
        jobId: l.jobId ? String(l.jobId) : null,
        resumeId: l.resumeId ? String(l.resumeId) : null,
        metadata: l.metadata,
      })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      limit,
      actions: ACTIONS,
    })
  }),
)

// ---------- System-wide usage stats ----------
const ACTIVITY_DAYS = 14
const dayKey = (d) => d.toISOString().slice(0, 10)

router.get(
  '/stats',
  wrap(async (_req, res) => {
    const today = new Date()
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (ACTIVITY_DAYS - 1)))
    const byDay = (model, match) =>
      model.aggregate([{ $match: { ...match, createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } }])

    const [users, jobTotals, resumeCounts, scoreCounts, scoreAvg, timing, failed, uploads, runs, jobsByOwner, resumesByOwner, recruiters] = await Promise.all([
      User.aggregate([{ $group: { _id: { role: '$role', active: { $ne: ['$isActive', false] } }, n: { $sum: 1 } } }]),
      Job.aggregate([{ $group: { _id: null, total: { $sum: 1 }, blind: { $sum: { $cond: ['$blindScreeningEnabled', 1, 0] } } } }]),
      Resume.aggregate([{ $group: { _id: '$parseStatus', n: { $sum: 1 } } }]),
      Score.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      Score.aggregate([{ $group: { _id: null, avg: { $avg: '$overallScore' } } }]),
      AuditLog.aggregate([
        { $match: { action: 'score_computed' } },
        { $group: { _id: null, runs: { $sum: 1 }, avgMs: { $avg: '$metadata.durationMs' }, maxMs: { $max: '$metadata.durationMs' } } },
      ]),
      AuditLog.countDocuments({ action: 'score_failed' }),
      byDay(Resume, {}),
      byDay(AuditLog, { action: 'score_computed' }),
      Job.aggregate([{ $group: { _id: '$createdBy', jobs: { $sum: 1 } } }]),
      Resume.aggregate([{ $group: { _id: '$ownerId', resumes: { $sum: 1 } } }]),
      User.find({ role: 'recruiter' }).select('name email isActive').lean(),
    ])

    const userCount = (role, active) => users.filter((u) => (role ? u._id.role === role : true) && (active === undefined ? true : u._id.active === active)).reduce((s, u) => s + u.n, 0)
    const resumeBy = (status) => resumeCounts.find((r) => r._id === status)?.n ?? 0
    const scoreBy = (status) => scoreCounts.find((s) => s._id === status)?.n ?? 0

    const uploadMap = Object.fromEntries(uploads.map((u) => [u._id, u.n]))
    const runMap = Object.fromEntries(runs.map((u) => [u._id, u.n]))
    const daily = Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
      const date = dayKey(new Date(start.getTime() + i * DAY_MS))
      return { date, uploads: uploadMap[date] ?? 0, scoringRuns: runMap[date] ?? 0 }
    })

    const jobsMap = Object.fromEntries(jobsByOwner.map((j) => [String(j._id), j.jobs]))
    const resumesMap = Object.fromEntries(resumesByOwner.map((r) => [String(r._id), r.resumes]))
    const topRecruiters = recruiters
      .map((u) => ({ id: String(u._id), name: u.name, email: u.email, isActive: u.isActive !== false, jobs: jobsMap[String(u._id)] ?? 0, resumes: resumesMap[String(u._id)] ?? 0 }))
      .filter((u) => u.jobs > 0 || u.resumes > 0)
      .sort((a, b) => b.resumes - a.resumes || b.jobs - a.jobs)
      .slice(0, 5)

    const scoringRuns = timing[0]?.runs ?? 0
    res.json({
      users: { total: userCount(), admins: userCount('admin'), recruiters: userCount('recruiter'), active: userCount(undefined, true), deactivated: userCount(undefined, false) },
      jobs: { total: jobTotals[0]?.total ?? 0, blindScreening: jobTotals[0]?.blind ?? 0 },
      resumes: { total: resumeCounts.reduce((s, r) => s + r.n, 0), parsed: resumeBy('parsed'), pending: resumeBy('pending') + resumeBy('parsing'), failed: resumeBy('failed') },
      scores: {
        total: scoreCounts.reduce((s, r) => s + r.n, 0),
        averageScore: scoreAvg[0] ? Math.round(scoreAvg[0].avg) : null,
        shortlisted: scoreBy('shortlisted'),
        rejected: scoreBy('rejected'),
        underReview: scoreBy('under_review'),
      },
      processing: {
        scoringRuns,
        failedRuns: failed,
        failureRate: scoringRuns + failed > 0 ? Math.round((failed / (scoringRuns + failed)) * 1000) / 10 : null,
        averageMs: timing[0]?.avgMs != null ? Math.round(timing[0].avgMs) : null,
        slowestMs: timing[0]?.maxMs != null ? Math.round(timing[0].maxMs) : null,
      },
      daily,
      topRecruiters,
    })
  }),
)

export default router
