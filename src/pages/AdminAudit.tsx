import Loader from '../components/Loader'
import { Fragment, useEffect, useState } from 'react'
import { ScrollText } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { EmptyState } from '../components/ui'
import type { AdminUser, AuditEntry, AuditPage } from '../types'

const PAGE_SIZE = 25

const LABELS: Record<string, string> = {
  user_signup: 'Account created',
  job_created: 'Job created',
  job_updated: 'Job edited',
  job_deleted: 'Job deleted',
  weights_changed: 'Weights changed',
  scores_recomputed: 'Scores recomputed',
  resumes_uploaded: 'Resumes uploaded',
  resume_deleted: 'Resume deleted',
  resume_viewed: 'Resume viewed',
  score_computed: 'Score computed',
  score_failed: 'Scoring failed',
  candidate_status_changed: 'Decision',
  explanation_generated: 'AI explanation',
  questions_generated: 'Interview questions',
  user_role_changed: 'Role changed',
  user_deactivated: 'User deactivated',
  user_reactivated: 'User reactivated',
}

const pct = (n: number) => Math.round(n * 100)
const PART_LABEL: Record<string, string> = { skills: 'Skills coverage', experience: 'Experience', education: 'Education', text: 'Text similarity' }
const PART_SHORT: Record<string, string> = { skills: 'skills', experience: 'experience', education: 'education', text: 'text' }

// "skills 40 / experience 25 / education 15 / text 20". Entries from before experience and education counted only have two.
function weightText(w: Record<string, number> | undefined): string {
  if (!w) return 'no weights recorded'
  return ['skills', 'experience', 'education', 'text']
    .filter((k) => w[k] !== undefined && (w[k] > 0 || k === 'skills' || k === 'text'))
    .map((k) => `${PART_SHORT[k]} ${pct(w[k])}`)
    .join(' / ')
}
const STATUS = (s: string) => (s === 'pending' ? 'unreviewed' : s.replace('_', ' '))

interface ScorePart {
  key: string
  score: number
  weight: number
}

// The parts of one scoring run. Newer entries list them; entries from before experience and education counted have skills and text only.
function scoreParts(m: Record<string, any>): ScorePart[] {
  if (Array.isArray(m.parts)) return m.parts
  return [
    { key: 'skills', score: m.skillScore, weight: m.weights?.skills ?? 0 },
    { key: 'text', score: m.textScore, weight: m.weights?.text ?? 0 },
  ]
}

// One readable line per entry. Identity is only ever shown when the job was not blind.
function describe(e: AuditEntry): string {
  const m = e.metadata
  const job = m.jobTitle ? `“${m.jobTitle}”` : 'a job'
  const resume = m.resumeLabel ?? (m.blind ? 'A resume (identity hidden)' : 'A resume')
  switch (e.action) {
    case 'user_signup':
      return `New ${m.role} account: ${m.email}`
    case 'job_created':
      return `Created ${job} · ${m.requiredSkills?.length ?? 0} required skills · weights ${weightText(m.weights)}${m.blind ? ' · blind screening' : ''}`
    case 'job_updated':
      return `Edited ${job}: ${m.changed?.length ? m.changed.join(', ') : 'no scoring inputs'}${m.rescoring ? ` · re-scoring ${m.rescoring} resumes` : ''}`
    case 'job_deleted':
      return `Deleted ${job} and its ${m.resumesRemoved} resume${m.resumesRemoved === 1 ? '' : 's'}`
    case 'weights_changed':
      return `${job}: ${weightText(m.from)} → ${weightText(m.to)} · ${m.scoresRecomputed} scores recomputed`
    case 'scores_recomputed':
      return `${job}: ${m.scoresRecomputed} scores recomputed because the ${m.reason} changed · ${m.minExperienceYears ? `${m.minExperienceYears}+ years` : 'no minimum experience'}, ${m.minEducationLevel === 'none' ? 'no minimum education' : `${m.minEducationLevel} or higher`} · weights ${weightText(m.weights)}`
    case 'resumes_uploaded':
      return `Uploaded ${m.count} resume${m.count === 1 ? '' : 's'} to ${job}`
    case 'resume_deleted':
      return `${resume} deleted from ${job}`
    case 'resume_viewed':
      return `${resume} opened in ${job}`
    case 'score_computed':
      return `${resume} scored ${m.overallScore} in ${job} · ${scoreParts(m)
        .map((p) => `${PART_SHORT[p.key]} ${p.score} × ${pct(p.weight)}%`)
        .join(' + ')}`
    case 'score_failed':
      return `${resume} could not be scored in ${job}: ${m.error}`
    case 'candidate_status_changed':
      return `A candidate in ${job}: ${STATUS(m.from)} → ${STATUS(m.to)}${m.identityRevealed ? ' · identity revealed' : ''}`
    case 'explanation_generated':
      return `${resume}: explanation written in ${job} · ${m.source === 'model' ? `by ${m.model} in ${m.durationMs ? Math.round(m.durationMs / 100) / 10 : '?'} s` : 'standard summary (no AI model)'}`
    case 'questions_generated':
      return `${resume}: interview questions written in ${job} · ${m.source === 'model' ? `by ${m.model} in ${m.durationMs ? Math.round(m.durationMs / 100) / 10 : '?'} s` : 'standard questions (no AI model)'}`
    case 'user_role_changed':
      return `${m.targetEmail}: ${m.from} → ${m.to}`
    case 'user_deactivated':
      return `${m.targetEmail} was deactivated`
    case 'user_reactivated':
      return `${m.targetEmail} was reactivated`
    default:
      return e.action
  }
}

function Detail({ e }: { e: AuditEntry }) {
  const m = e.metadata
  if (e.action === 'score_computed') {
    const parts = scoreParts(m)
    return (
      <div className="grid gap-6 px-6 py-5 text-sm md:grid-cols-2">
        <div>
          <p className="font-semibold">How the score was produced</p>
          <dl className="mt-3 space-y-1">
            {parts.map((p) => (
              <div key={p.key} className="flex justify-between gap-4">
                <dt className="text-muted">{PART_LABEL[p.key] ?? p.key}</dt>
                <dd className="tabular-nums">
                  {p.score} × {pct(p.weight)}% = {Math.round(p.score * p.weight * 10) / 10}
                </dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{m.overallScore}</dd>
            </div>
          </dl>
          {m.semanticScore !== undefined && (
            <p className="mt-3 text-xs text-faint">
              {m.semanticScore !== null ? `Text similarity: keywords ${m.lexicalScore} (40%) and meaning ${m.semanticScore} (60%).` : 'Text similarity used keyword matching only (the language model was not available).'}
            </p>
          )}
          {Array.isArray(m.parts) && <p className="mt-1 text-xs text-faint">Job weights set: {weightText(m.weights)}. Parts the job does not use are left out and their weight is shared among the rest.</p>}
          <p className="mt-4 text-xs text-faint">
            Trigger: {String(m.trigger).replace('_', ' ')} · Engine: {m.engine} · Took {m.durationMs} ms · {m.blind ? 'Blind screening on' : 'Blind screening off'}
          </p>
          {m.blind && <p className="mt-1 text-xs text-faint">Identity fields removed before scoring: {m.identityFieldsRemoved?.join(', ') || 'none detected'}</p>}
        </div>
        <div>
          <p className="font-semibold">Inputs</p>
          <p className="mt-3 text-xs text-muted">
            <span className="font-semibold text-ok">Matched:</span> {m.matchedSkills.join(', ') || 'none'}
          </p>
          <p className="mt-1 text-xs text-muted">
            <span className="font-semibold text-bad">Missing:</span> {m.missingSkills.join(', ') || 'none'}
          </p>
          <p className="mt-3 text-xs text-faint">Required skills at the time: {m.requiredSkills.join(', ')}</p>
        </div>
      </div>
    )
  }
  return (
    <dl className="grid gap-x-8 gap-y-2 px-6 py-5 text-sm sm:grid-cols-2">
      {Object.entries(m).map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 border-b border-line py-1 last:border-0">
          <dt className="text-muted">{k}</dt>
          <dd className="min-w-0 break-words text-right tabular-nums">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function AdminAudit() {
  const [params, setParams] = useSearchParams()
  const action = params.get('action') ?? ''
  const actorId = params.get('actorId') ?? ''
  const jobId = params.get('jobId') ?? ''
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [data, setData] = useState<AuditPage | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [error, setError] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    api
      .listUsers()
      .then((r) => setUsers(r.users))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    setData(null)
    setError('')
    setOpen(null)
    api
      .getAuditLogs({ action, actorId, jobId, from, to, page, limit: PAGE_SIZE })
      .then(setData)
      .catch((e: Error) => setError(e.message))
  }, [action, actorId, jobId, from, to, page])

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('page')
    setParams(next, { replace: true })
  }
  const goToPage = (p: number) => {
    const next = new URLSearchParams(params)
    next.set('page', String(p))
    setParams(next)
  }
  const filtering = Boolean(action || actorId || jobId || from || to)

  return (
    <div className="container-wide py-12">
      <h1 className="font-heading text-xl font-medium">Audit log</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted">Every scoring run and key action, newest first. Entries cannot be edited or deleted. In blind-screening jobs the log never records candidate names or file names.</p>

      <div className="mt-8 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="f-action" className="field-label">
            Action
          </label>
          <select id="f-action" className="input w-52" value={action} onChange={(e) => setFilter('action', e.target.value)}>
            <option value="">All actions</option>
            {(data?.actions ?? Object.keys(LABELS)).map((a) => (
              <option key={a} value={a}>
                {LABELS[a] ?? a}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-actor" className="field-label">
            Done by
          </label>
          <select id="f-actor" className="input w-56" value={actorId} onChange={(e) => setFilter('actorId', e.target.value)}>
            <option value="">Anyone</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.role})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-from" className="field-label">
            From
          </label>
          <input id="f-from" type="date" className="input w-44" value={from} max={to || undefined} onChange={(e) => setFilter('from', e.target.value)} />
        </div>
        <div>
          <label htmlFor="f-to" className="field-label">
            To
          </label>
          <input id="f-to" type="date" className="input w-44" value={to} min={from || undefined} onChange={(e) => setFilter('to', e.target.value)} />
        </div>
        {filtering && (
          <button type="button" className="btn btn-ghost" onClick={() => setParams({}, { replace: true })}>
            Clear filters
          </button>
        )}
      </div>

      {jobId && (
        <p className="mt-3 text-sm text-muted">
          Showing one job only.{' '}
          <button type="button" className="link cursor-pointer" onClick={() => setFilter('jobId', '')}>
            Show all jobs
          </button>
        </p>
      )}

      {error && (
        <p role="alert" className="mt-6 rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
      {!data && !error && <Loader label="Loading the audit log" />}

      {data && data.total === 0 && (
        <div className="mt-8">
          <EmptyState icon={ScrollText} title={filtering ? 'No entries match these filters' : 'Nothing recorded yet'}>
            {filtering ? 'Try a wider date range or a different action.' : 'Entries appear as recruiters create jobs, upload resumes and make decisions.'}
          </EmptyState>
        </div>
      )}

      {data && data.total > 0 && (
        <>
          <div className="card mt-6 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-faint">
                  <th scope="col" className="px-6 py-3 font-medium">When</th>
                  <th scope="col" className="px-6 py-3 font-medium">Action</th>
                  <th scope="col" className="px-6 py-3 font-medium">Done by</th>
                  <th scope="col" className="px-6 py-3 font-medium">What happened</th>
                  <th scope="col" className="px-6 py-3 font-medium">
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.logs.map((e) => {
                  const isOpen = open === e.id
                  return (
                    <Fragment key={e.id}>
                      <tr className="border-b border-line align-top">
                        <td className="whitespace-nowrap px-6 py-4 text-muted">{new Date(e.createdAt).toLocaleString()}</td>
                        <td className="px-6 py-4">
                          <span className={e.action === 'score_failed' ? 'chip chip-bad' : 'chip'}>{LABELS[e.action] ?? e.action}</span>
                        </td>
                        <td className="px-6 py-4">{e.actor ? <span title={e.actor.email}>{e.actor.name}</span> : <span className="text-faint">System</span>}</td>
                        <td className="px-6 py-4">
                          {describe(e)}
                          {e.jobId && !jobId && (
                            <button type="button" className="link ml-3 cursor-pointer text-xs" onClick={() => setFilter('jobId', e.jobId as string)}>
                              Only this job
                            </button>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button type="button" className="btn btn-secondary px-3" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
                            {isOpen ? 'Hide' : 'Details'}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="border-b border-line bg-page">
                          <td colSpan={5} className="p-0">
                            <Detail e={e} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <span>
              {data.total} entr{data.total === 1 ? 'y' : 'ies'} · page {data.page} of {data.pages}
            </span>
            <span className="flex gap-2">
              <button type="button" className="btn btn-secondary" disabled={data.page <= 1} onClick={() => goToPage(data.page - 1)}>
                Previous
              </button>
              <button type="button" className="btn btn-secondary" disabled={data.page >= data.pages} onClick={() => goToPage(data.page + 1)}>
                Next
              </button>
            </span>
          </div>
        </>
      )}
    </div>
  )
}
