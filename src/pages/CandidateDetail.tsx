import { PageLoader } from '../components/Loader'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import ConfirmDialog from '../components/ConfirmDialog'
import AiInsight from '../components/AiInsight'
import { useRanking } from '../lib/useRanking'
import { EducationList, ExperienceList, FitLine, ParseBadges, ScoreBar, ScoreStack, StatusActions, StatusChip, ToastRegion, ViewResumeButton } from '../components/ui'
import { educationFit, experienceFit, requirementSentence } from '../types'
import { PARTS, applicable, breakdown, partsOf } from '../lib/weights'

export default function CandidateDetail() {
  const { id = '', resumeId = '' } = useParams()
  // Only this candidate is loaded, not the whole job; their rank is still the place in the whole job.
  const { ranking, error, notice, setStatus, notify } = useRanking(id, { ids: [resumeId] })
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const deleteResume = async () => {
    setDeleteBusy(true)
    try {
      await api.deleteResume(resumeId)
      navigate(`/jobs/${id}/ranking`)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not delete the resume', 'bad')
      setConfirming(false)
      setDeleteBusy(false)
    }
  }

  if (error && !ranking) {
    return (
      <div className="container-page py-12">
        <p role="alert" className="rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      </div>
    )
  }
  if (!ranking) return <PageLoader label="Loading candidate" />

  const c = ranking.candidates.find((x) => x.resumeId === resumeId)
  const back = (
    <Link to={`/jobs/${id}/ranking`} className="link text-sm">
      Back to ranking
    </Link>
  )
  if (!c) {
    return (
      <div className="container-page py-12">
        {back}
        <p className="mt-6 text-sm text-muted">This candidate is not scored yet or does not exist in this job.</p>
      </div>
    )
  }

  const job = ranking.job
  const w = job.scoringWeights
  const use = applicable(job)
  const bd = breakdown(w, partsOf(c), use)
  const total = c.matchedSkills.length + c.missingSkills.length
  const expFit = experienceFit(job, c.totalExperienceYears)
  const eduFit = educationFit(job, c.highestEducation)
  const needsFit = expFit.state !== 'none' || eduFit.state !== 'none'
  const blindHidden = job.blindScreeningEnabled && c.status !== 'shortlisted'

  return (
    <div className="container-page py-12">
      {back}
      <div className="mt-4 flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="text-sm text-muted">
            Rank {c.rank} of {ranking.counts.all} · {ranking.job.title}
          </p>
          <h1 className="mt-1 font-heading text-xl font-medium">{c.candidateName}</h1>
          <p className="mt-1 text-xs text-faint">{c.fileName}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2 empty:hidden">
            {c.status !== 'pending' && <StatusChip status={c.status} />}
            <ParseBadges candidate={c} />
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-faint">Overall score</p>
          <p className="mt-1 inline-block rounded-ui bg-gold-tint px-3 py-1 font-heading text-2xl font-medium text-gold-ink">{c.overallScore}</p>
        </div>
      </div>

      <div className="card mt-8 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <StatusActions candidate={c} onChange={setStatus} withReview />
          <ViewResumeButton
            resumeId={c.resumeId}
            name={c.candidateName}
            locked={ranking.job.blindScreeningEnabled && c.status !== 'shortlisted'}
            onError={(m) => notify(m, 'bad')}
            label={c.fileType === 'docx' ? 'Download resume' : 'View resume'}
            fileType={c.fileType}
          />
        </div>
      </div>

      <div className="card mt-6 p-6">
        <AiInsight scoreId={c.scoreId} />
      </div>

      <div className="card mt-6 grid gap-8 p-6 md:grid-cols-2">
        <div className="space-y-6">
          <div>
            <h2 className="font-heading text-lg font-semibold">Why this score</h2>
            <p className="mt-2 text-sm text-muted">{c.summary}</p>
            {requirementSentence(job, c) && <p className="mt-2 text-sm text-muted">{requirementSentence(job, c)}</p>}
          </div>
          <ScoreStack candidate={c} weights={w} job={job} />
          {bd.rows.map((r) => (
            <ScoreBar key={r.key} label={PARTS.find((p) => p.key === r.key)?.label ?? r.key} value={r.score} weight={r.weight} />
          ))}
          <p className="text-xs text-faint">
            {c.semanticScore !== null
              ? `Text similarity is 40% keywords (${c.lexicalScore ?? '-'}) and 60% meaning matched by an AI language model (${c.semanticScore}).`
              : 'Text similarity used keyword matching only, because the language model was not available when this resume was scored.'}
            {PARTS.filter((p) => !use[p.key]).length > 0 && ` ${PARTS.filter((p) => !use[p.key]).map((p) => p.label).join(' and ')} not counted: this job sets no minimum for it.`}
          </p>
        </div>

        <div className="space-y-6">
          <div>
            <h2 className="mb-2 text-sm font-semibold">
              Matched skills ({c.matchedSkills.length} of {total})
            </h2>
            <div className="flex flex-wrap gap-2">
              {c.matchedSkills.length ? (
                c.matchedSkills.map((s) => (
                  <span key={s} className="chip chip-ok">
                    ✓ {s}
                  </span>
                ))
              ) : (
                <span className="text-sm text-faint">None of the required skills found.</span>
              )}
            </div>
          </div>
          <div>
            <h2 className="mb-2 text-sm font-semibold">Missing skills ({c.missingSkills.length})</h2>
            <div className="flex flex-wrap gap-2">
              {c.missingSkills.length ? (
                c.missingSkills.map((s) => (
                  <span key={s} className="chip chip-bad">
                    ✕ {s}
                  </span>
                ))
              ) : (
                <span className="text-sm text-faint">Nothing missing.</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {(needsFit || c.contact || blindHidden) && (
        <div className="card mt-6 grid gap-8 p-6 md:grid-cols-2">
          <div>
            <h2 className="font-heading text-lg font-semibold">Against the job’s requirements</h2>
            {needsFit ? (
              <>
                <dl className="mt-3 space-y-1">
                  <FitLine label="Experience" fit={expFit} />
                  <FitLine label="Education" fit={eduFit} />
                </dl>
                <p className="mt-3 text-xs text-faint">Shown to help your decision. These do not change the score.</p>
              </>
            ) : (
              <p className="mt-3 text-sm text-faint">This job has no minimum experience or education. You can add them with Edit.</p>
            )}
          </div>
          <div>
            <h2 className="font-heading text-lg font-semibold">Contact</h2>
            {c.contact && (c.contact.email || c.contact.phone || c.contact.links.length > 0) ? (
              <ul className="mt-3 space-y-1 text-sm">
                {c.contact.email && <li>{c.contact.email}</li>}
                {c.contact.phone && <li>{c.contact.phone}</li>}
                {c.contact.links.map((l) => (
                  <li key={l} className="break-all text-muted">
                    {l}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-faint">
                {blindHidden ? 'Hidden by blind screening until this candidate is shortlisted.' : 'No contact details found in the resume.'}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="card mt-6 grid gap-8 p-6 md:grid-cols-2">
        <div>
          <h2 className="font-heading text-lg font-semibold">Experience</h2>
          {c.totalExperienceYears !== null && (
            <p className="mt-2 text-sm text-muted">
              About {c.totalExperienceYears} years in total <span className="text-faint">· from {c.experienceSource}</span>
            </p>
          )}
          {c.experienceDetails.length ? (
            <ExperienceList entries={c.experienceDetails} />
          ) : c.experience.length ? (
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {c.experience.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-faint">No dated roles found in the resume.</p>
          )}
        </div>
        <div>
          <h2 className="font-heading text-lg font-semibold">Education</h2>
          {c.educationDetails.length ? (
            <EducationList entries={c.educationDetails} />
          ) : c.education.length ? (
            <ul className="mt-3 space-y-2 text-sm text-muted">
              {c.education.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-faint">No education lines found in the resume.</p>
          )}
          {c.certifications.length > 0 && (
            <>
              <h3 className="mt-6 text-sm font-semibold">Certifications</h3>
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {c.certifications.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {(c.warnings.length > 0 || c.ocrUsed) && (
        <div className="mt-6 rounded-ui bg-gold-tint px-4 py-3 text-sm">
          <p className="font-medium">How this resume was read</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
            {c.ocrUsed && (
              <li>
                It was a scanned image, so the text was read with OCR
                {c.parseConfidence !== null && ` (${Math.round(c.parseConfidence * 100)}% average confidence)`}. Check the original if a detail looks wrong.
              </li>
            )}
            {c.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8">
        <button type="button" className="cursor-pointer text-sm font-medium text-bad underline underline-offset-[3px] t-ui hover:text-navy" onClick={() => setConfirming(true)}>
          Delete this resume
        </button>
      </div>

      {confirming && (
        <ConfirmDialog title="Delete this resume?" confirmLabel="Delete resume" busy={deleteBusy} onConfirm={deleteResume} onCancel={() => setConfirming(false)}>
          This removes the uploaded file and this candidate&apos;s score from the job. This cannot be undone.
        </ConfirmDialog>
      )}

      <ToastRegion notice={notice} />
    </div>
  )
}
