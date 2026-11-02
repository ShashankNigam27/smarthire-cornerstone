import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CircleQuestionMark, Eye } from 'lucide-react'
import { fetchResumeBlobUrl } from '../lib/api'
import AiInsight from './AiInsight'
import type { Notice } from '../lib/useRanking'
import { requirementSentence, type EducationEntry, type ExperienceEntry, type Fit, type Job, type RankedCandidate, type ScoreStatus, type Weights } from '../types'
import { PARTS, applicable, breakdown, partsOf } from '../lib/weights'

const ONE_DECIMAL = (n: number) => (Math.round(n * 10) / 10).toString()

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="card p-10 text-center">
      <Icon size={28} className="mx-auto text-faint" aria-hidden />
      <p className="mt-4 font-heading text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ToastRegion({ notice }: { notice: Notice | null }) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-10 flex justify-center px-4">
      {notice && (
        <p className={`pointer-events-auto rounded-ui px-4 py-3 text-sm font-medium text-white shadow-hair ${notice.tone === 'ok' ? 'bg-navy' : 'bg-bad'}`}>
          {notice.text}
        </p>
      )}
    </div>
  )
}

const STATUS_CHIP: Record<Exclude<ScoreStatus, 'pending'>, { label: string; cls: string }> = {
  shortlisted: { label: 'Shortlisted', cls: 'chip chip-ok' },
  rejected: { label: 'Rejected', cls: 'chip chip-bad' },
  under_review: { label: 'Under review', cls: 'chip bg-gold-tint text-gold-ink border-transparent' },
}

export function StatusChip({ status }: { status: ScoreStatus }) {
  if (status === 'pending') return null
  const s = STATUS_CHIP[status]
  return <span className={s.cls}>{s.label}</span>
}

export function StatusActions({
  candidate,
  onChange,
  withReview = false,
}: {
  candidate: RankedCandidate
  onChange: (c: RankedCandidate, s: ScoreStatus) => void
  withReview?: boolean
}) {
  const toggle = (target: ScoreStatus) => onChange(candidate, candidate.status === target ? 'pending' : target)
  const pressed = (s: ScoreStatus) => candidate.status === s

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-pressed={pressed('shortlisted')}
        onClick={() => toggle('shortlisted')}
        className={`btn px-3 ${pressed('shortlisted') ? 'bg-ok text-white' : 'btn-secondary'}`}
      >
        Shortlist
      </button>
      <button
        type="button"
        aria-pressed={pressed('rejected')}
        onClick={() => toggle('rejected')}
        className={`btn px-3 ${pressed('rejected') ? 'bg-bad text-white' : 'btn-secondary'}`}
      >
        Reject
      </button>
      {withReview && (
        <button
          type="button"
          aria-pressed={pressed('under_review')}
          onClick={() => toggle('under_review')}
          className={`btn px-3 ${pressed('under_review') ? 'bg-gold-tint text-gold-ink' : 'btn-secondary'}`}
        >
          Mark under review
        </button>
      )}
    </div>
  )
}

// How the resume was read. Scanned files went through OCR, which can misread text, so a low-confidence read is flagged for a human look.
export function ParseBadges({ candidate }: { candidate: Pick<RankedCandidate, 'fileType' | 'ocrUsed' | 'parseConfidence' | 'warnings'> }) {
  const low = candidate.ocrUsed && candidate.parseConfidence !== null && candidate.parseConfidence < 0.85
  const needsReview = low || candidate.warnings.length > 0
  return (
    <>
      {candidate.fileType === 'docx' && <span className="chip">Word</span>}
      {candidate.ocrUsed && (
        <span className="chip" title={candidate.parseConfidence !== null ? `Read from a scanned image, ${Math.round(candidate.parseConfidence * 100)}% average confidence` : 'Read from a scanned image'}>
          Scanned
        </span>
      )}
      {needsReview && (
        <span className="chip bg-gold-tint text-gold-ink border-transparent" title={candidate.warnings.join(' ') || 'Low reading confidence'}>
          Check parsing
        </span>
      )}
    </>
  )
}

const FIT_STYLE: Record<Fit['state'], string> = {
  met: 'text-ok',
  short: 'text-bad',
  unknown: 'text-gold-ink',
  none: 'text-faint',
}
const FIT_MARK: Record<Fit['state'], string> = { met: '✓', short: '✕', unknown: '?', none: '–' }

export function FitLine({ label, fit }: { label: string; fit: Fit }) {
  return (
    <div className="flex gap-2 text-sm">
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd className={FIT_STYLE[fit.state]}>
        <span aria-hidden>{FIT_MARK[fit.state]} </span>
        {fit.text}
      </dd>
    </div>
  )
}

const monthsLabel = (m: number) => {
  const y = Math.floor(m / 12)
  const r = m % 12
  return [y ? `${y} yr${y === 1 ? '' : 's'}` : '', r ? `${r} mo` : ''].filter(Boolean).join(' ') || '< 1 mo'
}

export function ExperienceList({ entries }: { entries: ExperienceEntry[] }) {
  return (
    <ul className="mt-3 space-y-3 text-sm">
      {entries.map((e, i) => (
        <li key={i}>
          <p className="font-medium">{[e.title, e.company].filter(Boolean).join(' · ') || 'Role'}</p>
          <p className="text-muted">
            {e.start} – {e.end} · {monthsLabel(e.durationMonths)}
          </p>
        </li>
      ))}
    </ul>
  )
}

export function EducationList({ entries }: { entries: EducationEntry[] }) {
  return (
    <ul className="mt-3 space-y-3 text-sm">
      {entries.map((e, i) => {
        const headline = [e.degree, e.field].filter(Boolean).join(' in ')
        return (
          <li key={i}>
            <p className="font-medium">{headline || e.text}</p>
            {(e.institution || e.year) && <p className="text-muted">{[e.institution, e.year].filter(Boolean).join(' · ')}</p>}
          </li>
        )
      })}
    </ul>
  )
}

const STACK_COLOR: Record<string, string> = { skills: 'bg-navy', experience: 'bg-gold', education: 'bg-ok', text: 'bg-faint' }

// One bar made of the parts' contributions: each segment is that part's score x its share, so together they add up to the total.
export function ScoreStack({ candidate, weights, job }: { candidate: RankedCandidate; weights: Weights; job: Job }) {
  const bd = breakdown(weights, partsOf(candidate), applicable(job))
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-ui bg-paper" role="img" aria-label={`Score ${bd.overall} out of 100: ${bd.rows.map((r) => `${PARTS.find((p) => p.key === r.key)?.label} ${ONE_DECIMAL(r.points)}`).join(', ')}`}>
        {bd.rows.map((r) => (
          <div key={r.key} className={STACK_COLOR[r.key]} style={{ width: `${Math.max(0, r.points)}%` }} title={`${PARTS.find((p) => p.key === r.key)?.label}: ${ONE_DECIMAL(r.points)} points`} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {bd.rows.map((r) => (
          <li key={r.key} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-sm ${STACK_COLOR[r.key]}`} aria-hidden />
            {PARTS.find((p) => p.key === r.key)?.label} {ONE_DECIMAL(r.points)}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ScoreBar({ label, value, weight }: { label: string; value: number; weight: number }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted">
          {value}/100 <span className="text-faint">· weight {Math.round(weight * 100)}%</span>
        </span>
      </div>
      <div className="h-2 w-full rounded-ui bg-paper" role="img" aria-label={`${label} ${value} out of 100`}>
        <div className="h-2 rounded-ui bg-navy" style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}

export function ViewResumeButton({
  resumeId,
  name,
  locked,
  onError,
  label,
  fileType = 'pdf',
}: {
  resumeId: string
  name: string
  locked: boolean
  onError: (message: string) => void
  label?: string
  fileType?: 'pdf' | 'docx'
}) {
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState<string | null>(null)

  const open = async () => {
    setBusy(true)
    try {
      const blobUrl = await fetchResumeBlobUrl(resumeId)
      if (fileType === 'docx') {
        // Browsers cannot show Word files inline, so this downloads the original instead.
        const a = document.createElement('a')
        a.href = blobUrl
        a.download = `${name}.docx`
        a.click()
        setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
      } else {
        setUrl(blobUrl)
      }
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Could not open the resume')
    } finally {
      setBusy(false)
    }
  }

  const close = () => {
    if (url) URL.revokeObjectURL(url)
    setUrl(null)
  }

  const title = locked ? 'Hidden by blind screening until this candidate is shortlisted' : fileType === 'docx' ? 'Download the uploaded Word resume' : 'View the uploaded resume'
  return (
    <>
      <button
        type="button"
        onClick={open}
        disabled={locked || busy}
        title={title}
        aria-label={`${locked ? 'Resume locked by blind screening for' : 'View resume for'} ${name}`}
        className="btn btn-secondary px-3"
      >
        <Eye size={18} aria-hidden />
        {label}
      </button>
      {url && <ResumeViewer url={url} name={name} onClose={close} />}
    </>
  )
}

function ResumeViewer({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Resume of ${name}`}
        className="card flex h-[90vh] w-full max-w-4xl flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 border-b border-line px-6 py-3">
          <h2 className="truncate font-heading text-lg font-semibold">Resume · {name}</h2>
          <div className="flex items-center gap-4">
            <a href={url} target="_blank" rel="noreferrer" className="link text-sm">
              Open in new tab
            </a>
            <button ref={closeRef} type="button" onClick={onClose} className="btn btn-secondary px-3">
              Close
            </button>
          </div>
        </div>
        <iframe src={url} title={`Resume of ${name}`} className="w-full flex-1 rounded-b-ui bg-paper" />
      </div>
    </div>
  )
}

const TIP_WIDTH = 340

// The score broken into its parts: used by the hover tip and at the top of the dialog.
function WhyBreakdown({ candidate, weights, job }: { candidate: RankedCandidate; weights: Weights; job: Job }) {
  const bd = breakdown(weights, partsOf(candidate), applicable(job))
  return (
    <>
      <p className="font-semibold">Why {candidate.overallScore}?</p>
      <p className="mt-1 text-muted">{candidate.summary}</p>
      {requirementSentence(job, candidate) && <p className="mt-1 text-muted">{requirementSentence(job, candidate)}</p>}
      <dl className="mt-3 space-y-1 border-t border-line pt-3">
        {bd.rows.map((r) => (
          <div key={r.key} className="flex justify-between gap-4">
            <dt className="text-muted">{PARTS.find((p) => p.key === r.key)?.label}</dt>
            <dd className="tabular-nums">
              {r.score} × {Math.round(r.weight * 100)}% = {ONE_DECIMAL(r.points)}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{candidate.overallScore}</dd>
        </div>
      </dl>
      <p className="mt-2 text-xs text-faint">
        {candidate.semanticScore !== null ? `Text similarity: keywords ${candidate.lexicalScore ?? '-'} (40%) and meaning ${candidate.semanticScore} (60%).` : 'Text similarity used keyword matching only.'}
      </p>
      <p className="mt-3 text-xs text-muted">
        <span className="font-semibold text-ok">Has:</span> {candidate.matchedSkills.join(', ') || 'none of the required skills'}
      </p>
      <p className="mt-1 text-xs text-muted">
        <span className="font-semibold text-bad">Missing:</span> {candidate.missingSkills.join(', ') || 'nothing'}
      </p>
    </>
  )
}

function WhyDialog({ candidate, weights, job, onClose }: { candidate: RankedCandidate; weights: Weights; job: Job; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Why ${candidate.candidateName} scored ${candidate.overallScore}`} className="card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-heading text-lg font-semibold">{candidate.candidateName}</h2>
          <button ref={closeRef} type="button" onClick={onClose} className="btn btn-secondary px-3">
            Close
          </button>
        </div>
        <div className="mt-3 text-sm">
          <WhyBreakdown candidate={candidate} weights={weights} job={job} />
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <AiInsight scoreId={candidate.scoreId} />
        </div>
      </div>
    </div>,
    document.body,
  )
}

// The question mark. Hover or focus shows the breakdown at once; a click opens the written explanation and the interview questions.
export function WhyTip({ candidate, weights, job }: { candidate: RankedCandidate; weights: Weights; job: Job }) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const skipFocus = useRef(false)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [dialog, setDialog] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean } | null>(null)
  const open = (hover || focus) && !dialog

  useEffect(() => {
    if (!open || !buttonRef.current) return
    const r = buttonRef.current.getBoundingClientRect()
    const left = Math.min(Math.max(8, r.right - TIP_WIDTH), window.innerWidth - TIP_WIDTH - 8)
    const above = r.bottom + 340 > window.innerHeight && r.top > 340
    setPos({ left, top: above ? r.top - 8 : r.bottom + 8, above })

    const close = () => {
      setHover(false)
      setFocus(false)
    }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const closeDialog = () => {
    setDialog(false)
    skipFocus.current = true // giving the button its focus back must not pop the hover tip open
    buttonRef.current?.focus()
  }
  const id = `why-${candidate.scoreId}`

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Why ${candidate.candidateName} scored ${candidate.overallScore}: explanation and interview questions`}
        aria-describedby={open ? id : undefined}
        aria-haspopup="dialog"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        onFocus={() => {
          if (skipFocus.current) skipFocus.current = false
          else setFocus(true)
        }}
        onBlur={() => setFocus(false)}
        onClick={() => {
          setHover(false)
          setFocus(false)
          setDialog(true)
        }}
        className="btn btn-secondary px-3"
      >
        <CircleQuestionMark size={18} aria-hidden />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            style={{ position: 'fixed', left: pos.left, top: pos.top, width: TIP_WIDTH, transform: pos.above ? 'translateY(-100%)' : undefined }}
            className="card z-50 p-4 text-sm"
          >
            <WhyBreakdown candidate={candidate} weights={weights} job={job} />
            <p className="mt-3 border-t border-line pt-3 text-xs text-faint">Click for a written explanation and interview questions.</p>
          </div>,
          document.body,
        )}
      {dialog && <WhyDialog candidate={candidate} weights={weights} job={job} onClose={closeDialog} />}
    </>
  )
}
