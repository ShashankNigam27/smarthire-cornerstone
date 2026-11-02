import { AuditLog } from './models.js'

export const ACTIONS = [
  'user_signup',
  'job_created',
  'job_updated',
  'job_deleted',
  'weights_changed',
  'scores_recomputed',
  'resumes_uploaded',
  'resume_deleted',
  'resume_viewed',
  'score_computed',
  'score_failed',
  'candidate_status_changed',
  'explanation_generated',
  'questions_generated',
  'user_role_changed',
  'user_deactivated',
  'user_reactivated',
]

// Writing the audit entry must never break the action being audited, so a failure is logged and swallowed.
export async function logAudit({ actorId = null, action, jobId = null, resumeId = null, metadata = {} }) {
  try {
    await AuditLog.create({ actorId, action, jobId, resumeId, metadata })
  } catch (err) {
    console.error(`[audit] could not record "${action}":`, err.message)
  }
}
