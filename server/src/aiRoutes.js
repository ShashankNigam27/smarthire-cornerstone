// Endpoints for the question-mark explanation and the interview questions. Both are POST because they may call the model.
// A model's answer is saved on the score and reused while the facts are unchanged; a plain fallback is never saved, so as soon
// as the model is running again the next click gets a real answer.
import { Router } from 'express'
import mongoose from 'mongoose'
import { Job, Resume, Score } from './models.js'
import { requireAuth, requireRecruiter } from './auth.js'
import { logAudit } from './audit.js'
import { LlmUnavailable, generateJson, llmStatus } from './llm.js'
import {
  EXPLANATION_SCHEMA,
  QUESTIONS_SCHEMA,
  buildFacts,
  buildQuestionSeeds,
  explanationPrompt,
  factsHash,
  questionsPrompt,
  templateExplanation,
  validateExplanation,
  validateQuestions,
} from './aiInsight.js'

const router = Router()
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

// A person cannot ask for more than this many model answers a minute (the model is one small program on one laptop).
const LIMIT_PER_MINUTE = Number(process.env.AI_RATE_LIMIT) || 20
const recent = new Map()
function allowed(userId) {
  const now = Date.now()
  const times = (recent.get(String(userId)) ?? []).filter((t) => now - t < 60_000)
  if (times.length >= LIMIT_PER_MINUTE) return false
  times.push(now)
  recent.set(String(userId), times)
  return true
}

// Two clicks on the same candidate at once share one model call.
const inFlight = new Map()
const once = (key, make) => {
  if (!inFlight.has(key)) inFlight.set(key, make().finally(() => inFlight.delete(key)))
  return inFlight.get(key)
}

async function loadContext(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(404).json({ error: 'Candidate not found.' })
    return null
  }
  const score = await Score.findById(req.params.id)
  const job = score && (await Job.findOne({ _id: score.jobId, createdBy: req.user._id }))
  const resume = score && (await Resume.findById(score.resumeId))
  if (!score || !job || !resume) {
    res.status(404).json({ error: 'Candidate not found.' })
    return null
  }
  const facts = buildFacts({ job, resume, score })
  return { score, job, resume, facts, hash: factsHash(facts) }
}

async function writeExplanation(f) {
  let reason = null
  let attempts = 0
  for (const prompt of [explanationPrompt(f), explanationPrompt(f, true)]) {
    attempts += 1
    try {
      const { data, ms, model } = await generateJson({ ...prompt, schema: EXPLANATION_SCHEMA })
      const problem = validateExplanation(data, f)
      if (!problem) {
        const points = templateExplanation(f)
        return { fit: f.fit, summary: data.summary.trim(), strengths: points.strengths, concerns: points.concerns, source: 'model', model, durationMs: ms, attempts }
      }
      reason = `The AI model's answer was rejected (${problem}), so the standard summary is shown.`
    } catch (err) {
      if (err instanceof LlmUnavailable) return { ...templateExplanation(f), source: 'template', reason: `${err.message} The standard summary is shown.`, attempts }
      reason = `${err.message} The standard summary is shown.`
    }
  }
  return { ...templateExplanation(f), source: 'template', reason, attempts }
}

async function writeQuestions(f) {
  const seeds = buildQuestionSeeds(f)
  let reason = null
  let attempts = 0
  for (const prompt of [questionsPrompt(f, seeds), questionsPrompt(f, seeds, true)]) {
    attempts += 1
    try {
      const { data, ms, model } = await generateJson({ ...prompt, schema: QUESTIONS_SCHEMA, maxTokens: 700 })
      const problem = validateQuestions(data, f)
      if (!problem) return { items: data.questions.map((q) => ({ category: q.category, text: q.text.trim() })), source: 'model', model, durationMs: ms, attempts }
      reason = `The AI model's questions were rejected (${problem}), so the standard questions are shown.`
    } catch (err) {
      if (err instanceof LlmUnavailable) return { items: seeds, source: 'template', reason: `${err.message} The standard questions are shown.`, attempts }
      reason = `${err.message} The standard questions are shown.`
    }
  }
  return { items: seeds, source: 'template', reason, attempts }
}

const view = (x) => ({ ...x, hash: undefined })

async function respond(kind, req, res, make) {
  const ctx = await loadContext(req, res)
  if (!ctx) return
  const cached = ctx.score.ai?.[kind]
  if (cached && cached.hash === ctx.hash && req.body?.refresh !== true) return res.json({ [kind]: view(cached), cached: true })
  if (!allowed(req.user._id)) return res.status(429).json({ error: 'You are asking for answers very quickly. Wait a few seconds and try again.' })

  const result = await once(`${ctx.score._id}:${kind}`, () => make(ctx.facts))
  if (result.source === 'model') {
    await Score.updateOne({ _id: ctx.score._id }, { $set: { [`ai.${kind}`]: { ...result, hash: ctx.hash, generatedAt: new Date() } } })
  }
  // The log keeps what was done and how it went, never the answer or anything from the résumé.
  await logAudit({
    actorId: req.user._id,
    action: kind === 'explanation' ? 'explanation_generated' : 'questions_generated',
    jobId: ctx.job._id,
    resumeId: ctx.resume._id,
    metadata: { jobTitle: ctx.job.title, blind: ctx.job.blindScreeningEnabled, source: result.source, model: result.model ?? null, durationMs: result.durationMs ?? null, attempts: result.attempts ?? null, reason: result.reason ?? null },
  })
  res.json({ [kind]: view({ ...result, generatedAt: new Date() }), cached: false })
}

router.get(
  '/ai/status',
  requireAuth,
  wrap(async (_req, res) => res.json(await llmStatus())),
)

router.post(
  '/scores/:id/explanation',
  requireAuth,
  requireRecruiter,
  wrap((req, res) => respond('explanation', req, res, writeExplanation)),
)

router.post(
  '/scores/:id/questions',
  requireAuth,
  requireRecruiter,
  wrap((req, res) => respond('questions', req, res, writeQuestions)),
)

export default router
