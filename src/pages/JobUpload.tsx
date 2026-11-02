import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { Dots } from '../components/Loader'
import type { Job, UploadedResumeStatus } from '../types'

const MAX_BYTES = 10 * 1024 * 1024
const MAX_FILES = 200
const POLL_MS = 1500

const isAllowed = (name: string) => /\.(pdf|docx)$/i.test(name)

function formatSize(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

const finished = (s?: UploadedResumeStatus) => s?.parseStatus === 'parsed' || s?.parseStatus === 'failed'

function StatusLabel({ status }: { status?: UploadedResumeStatus }) {
  if (!status || status.parseStatus === 'pending') return <span className="text-faint">Waiting</span>
  if (status.parseStatus === 'parsing') return <span className="text-gold-ink">Reading…</span>
  if (status.parseStatus === 'failed') return <span className="text-bad">Failed</span>
  return (
    <span className="text-ok">
      Done{status.ocrUsed ? ' · scanned, read with OCR' : ''}
      {status.warnings > 0 ? ' · check parsing' : ''}
    </span>
  )
}

export default function JobUpload() {
  const { id = '' } = useParams()
  const inputRef = useRef<HTMLInputElement>(null)
  const [job, setJob] = useState<Job | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // After the upload: the files that were sent, in order, with the server's id for each.
  const [sent, setSent] = useState<{ file: File; id: string }[] | null>(null)
  const [statuses, setStatuses] = useState<Record<string, UploadedResumeStatus>>({})

  useEffect(() => {
    api
      .getJob(id)
      .then((r) => setJob(r.job))
      .catch((e: Error) => setError(e.message))
  }, [id])

  // Poll until every uploaded file has been read, or failed.
  useEffect(() => {
    if (!sent) return
    const ids = sent.map((s) => s.id)
    let stopped = false
    let timer: ReturnType<typeof setTimeout>

    const tick = async () => {
      try {
        const { resumes } = await api.listResumeStatuses(id, ids)
        if (stopped) return
        const next = Object.fromEntries(resumes.map((r) => [r.id, r]))
        setStatuses(next)
        if (!ids.every((x) => finished(next[x]))) timer = setTimeout(tick, POLL_MS)
      } catch {
        if (!stopped) timer = setTimeout(tick, POLL_MS * 2)
      }
    }
    tick()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [sent, id])

  const addFiles = (list: FileList | null) => {
    if (!list) return
    const problems: string[] = []
    const accepted: File[] = []
    Array.from(list).forEach((f) => {
      if (!isAllowed(f.name)) problems.push(`${f.name} is not a PDF or Word (.docx) file`)
      else if (f.size > MAX_BYTES) problems.push(`${f.name} is larger than 10 MB`)
      else accepted.push(f)
    })
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}:${f.size}`))
      const merged = [...prev, ...accepted.filter((f) => !seen.has(`${f.name}:${f.size}`))]
      if (merged.length > MAX_FILES) {
        problems.push(`Only ${MAX_FILES} resumes can be uploaded at a time, so the extra ${merged.length - MAX_FILES} were left out`)
        return merged.slice(0, MAX_FILES)
      }
      return merged
    })
    setError(problems.join('. '))
  }

  const upload = async () => {
    setError('')
    setBusy(true)
    try {
      const { resumes } = await api.uploadResumes(id, files)
      setSent(files.map((file, i) => ({ file, id: resumes[i].id })))
      setFiles([])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setSent(null)
    setStatuses({})
  }

  const done = sent ? sent.filter((s) => finished(statuses[s.id])).length : 0
  const failed = sent ? sent.filter((s) => statuses[s.id]?.parseStatus === 'failed').length : 0
  const allDone = !!sent && done === sent.length

  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-2xl">
        <Link to="/jobs" className="link text-sm">
          Back to jobs
        </Link>
        <h1 className="mt-4 font-heading text-xl font-medium">Upload resumes</h1>
        <p className="mt-2 text-sm text-muted">
          {job ? (
            <>
              For <span className="font-medium text-navy">{job.title}</span> · scored against {job.requiredSkills.length} required skills.
            </>
          ) : (
            <Dots small />

          )}
        </p>

        {!sent && (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                addFiles(e.dataTransfer.files)
              }}
              className={`mt-8 rounded-ui border border-dashed p-10 text-center t-ui ${dragOver ? 'border-gold bg-gold-tint' : 'border-faint bg-white'}`}
            >
              <p className="font-heading text-lg font-semibold">Drop PDF or Word resumes here</p>
              <p className="mt-2 text-sm text-muted">Up to {MAX_FILES} files at a time, 10 MB each. Scanned PDFs are read with OCR.</p>
              <button type="button" className="btn btn-secondary mt-6" onClick={() => inputRef.current?.click()}>
                Choose files
              </button>
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx"
                multiple
                hidden
                onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))}
              />
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
                {error}
              </p>
            )}

            {files.length > 0 && (
              <div className="card mt-6">
                <p className="border-b border-line px-6 py-3 text-sm font-medium">
                  {files.length} file{files.length === 1 ? '' : 's'} ready
                </p>
                <ul className="max-h-72 divide-y divide-line overflow-y-auto">
                  {files.map((f) => (
                    <li key={`${f.name}:${f.size}`} className="flex items-center justify-between gap-4 px-6 py-3 text-sm">
                      <span className="min-w-0 truncate">{f.name}</span>
                      <span className="flex shrink-0 items-center gap-4 text-faint">
                        {formatSize(f.size)}
                        <button
                          type="button"
                          className="cursor-pointer text-muted t-ui hover:text-navy"
                          onClick={() => setFiles((prev) => prev.filter((x) => x !== f))}
                          aria-label={`Remove ${f.name}`}
                        >
                          Remove
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-8 flex items-center gap-4">
              <button type="button" className="btn btn-primary" disabled={files.length === 0 || busy} onClick={upload}>
                {busy ? `Uploading ${files.length} file${files.length === 1 ? '' : 's'}…` : files.length > 0 ? `Upload and score ${files.length} resume${files.length === 1 ? '' : 's'}` : 'Upload and score'}
              </button>
              <Link to={`/jobs/${id}/ranking`} className="link text-sm">
                Skip to ranking
              </Link>
            </div>
          </>
        )}

        {sent && (
          <section className="mt-8" aria-labelledby="progress-heading">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="progress-heading" className="font-heading text-lg font-semibold">
                {allDone ? 'All resumes read' : 'Reading and scoring…'}
              </h2>
              <p role="status" className="text-sm text-muted">
                {done} of {sent.length} done{failed > 0 ? ` · ${failed} failed` : ''}
              </p>
            </div>
            <div className="mt-3 h-2 w-full rounded-ui bg-paper" role="progressbar" aria-valuemin={0} aria-valuemax={sent.length} aria-valuenow={done} aria-label="Resumes read">
              <div className="h-2 rounded-ui bg-navy t-ui" style={{ width: `${sent.length ? (done / sent.length) * 100 : 0}%` }} />
            </div>

            <div className="card mt-4">
              <ul className="max-h-96 divide-y divide-line overflow-y-auto">
                {sent.map(({ file, id: resumeId }) => {
                  const st = statuses[resumeId]
                  return (
                    <li key={resumeId} className="px-6 py-3 text-sm">
                      <div className="flex items-center justify-between gap-4">
                        <span className="min-w-0 truncate">{file.name}</span>
                        <span className="shrink-0">
                          <StatusLabel status={st} />
                        </span>
                      </div>
                      {st?.parseStatus === 'failed' && st.error && <p className="mt-1 text-xs text-bad">{st.error}</p>}
                    </li>
                  )
                })}
              </ul>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link to={`/jobs/${id}/ranking`} className="btn btn-primary">
                {allDone ? 'View ranking' : 'View ranking now'}
              </Link>
              <button type="button" className="btn btn-secondary" onClick={reset}>
                Upload more
              </button>
              {!allDone && <p className="text-sm text-muted">You can leave this page. Reading carries on in the background.</p>}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
