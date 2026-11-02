import Loader from '../components/Loader'
import { useEffect, useState } from 'react'
import { Briefcase } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { EmptyState } from '../components/ui'
import ConfirmDialog from '../components/ConfirmDialog'
import { requirementLines, type Job, type JobStats } from '../types'
import { weightsLine } from '../lib/weights'

export default function Jobs() {
  const [jobs, setJobs] = useState<Job[] | null>(null)
  const [stats, setStats] = useState<JobStats | null>(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState<Job | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const load = () =>
    api
      .listJobs()
      .then((r) => {
        setJobs(r.jobs)
        setStats(r.stats)
      })
      .catch((e: Error) => setError(e.message))

  useEffect(() => {
    load()
  }, [])

  const confirmDelete = async () => {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await api.deleteJob(deleting._id)
      setDeleting(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete the job')
      setDeleting(null)
    } finally {
      setDeleteBusy(false)
    }
  }

  const newJob = (
    <Link to="/jobs/new" className="btn btn-primary">
      New job
    </Link>
  )
  const hasJobs = jobs !== null && jobs.length > 0

  return (
    <div className="container-narrow py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-xl font-medium">Your jobs</h1>
          <p className="mt-2 text-sm text-muted">Each job has its own resumes and its own ranking.</p>
        </div>
        {hasJobs && newJob}
      </div>

      {error && (
        <p role="alert" className="mt-8 rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}

      {jobs === null && !error && <Loader label="Loading jobs" />}

      {jobs && jobs.length === 0 && (
        <div className="mt-8">
          <EmptyState icon={Briefcase} title="No jobs yet" action={newJob}>
            Create your first job posting, then upload resumes to see them ranked.
          </EmptyState>
        </div>
      )}

      {hasJobs && stats && (
        <dl className="mt-8 grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Jobs', value: stats.totalJobs, hint: stats.totalJobs === 1 ? 'job posted' : 'jobs posted' },
            { label: 'Resumes processed', value: stats.processedResumes, hint: `of ${stats.totalResumes} uploaded` },
            { label: 'Average score', value: stats.averageScore ?? '—', hint: stats.averageScore === null ? 'no scored resumes yet' : 'across all scored resumes' },
          ].map((s) => (
            <div key={s.label} className="card flex flex-col p-6">
              <dt className="text-sm text-muted">{s.label}</dt>
              <dd className="mt-2 font-heading text-2xl font-medium leading-none">{s.value}</dd>
              <p className="mt-2 text-xs text-faint">{s.hint}</p>
            </div>
          ))}
        </dl>
      )}

      {hasJobs && (
        <ul className="mt-8 space-y-4">
          {jobs.map((job) => (
            <li key={job._id} className="card overflow-hidden">
              <div className="p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <h2 className="font-heading text-lg font-semibold">{job.title}</h2>
                  <p className="text-sm text-muted">
                    {job.requiredSkills.length} required skills · {job.resumeCount ?? 0} resumes · {job.scoredCount ?? 0} scored
                  </p>
                </div>
                <p className="mt-2 text-sm text-muted">
                  Weights: {weightsLine(job).replace('scored with ', '')}
                  {job.blindScreeningEnabled && ' · blind screening on'}
                </p>
                {requirementLines(job).length > 0 && <p className="mt-2 text-sm text-muted">Requires: {requirementLines(job).join(' · ')}</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                  {job.requiredSkills.slice(0, 8).map((s) => (
                    <span key={s} className="chip">
                      {s}
                    </span>
                  ))}
                  {job.requiredSkills.length > 8 && <span className="chip">+{job.requiredSkills.length - 8} more</span>}
                </div>
                <details className="mt-4">
                  <summary className="link cursor-pointer text-sm">View job description</summary>
                  <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm text-muted">{job.description}</p>
                </details>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-t border-line bg-page px-6 py-3">
                <Link to={`/jobs/${job._id}/ranking`} className="btn btn-secondary min-w-36">
                  View ranking
                </Link>
                <Link to={`/jobs/${job._id}/upload`} className="btn btn-secondary min-w-36">
                  Upload resumes
                </Link>
                <Link to={`/jobs/${job._id}/analytics`} className="link ml-2 text-sm">
                  Analytics
                </Link>
                <Link to={`/jobs/${job._id}/edit`} className="link text-sm">
                  Edit
                </Link>
                <button type="button" className="ml-auto cursor-pointer text-sm font-medium text-bad underline underline-offset-[3px] t-ui hover:text-navy" onClick={() => setDeleting(job)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {deleting && (
        <ConfirmDialog title={`Delete “${deleting.title}”?`} confirmLabel="Delete job" busy={deleteBusy} onConfirm={confirmDelete} onCancel={() => setDeleting(null)}>
          This permanently removes the job, its {deleting.resumeCount ?? 0} resume{deleting.resumeCount === 1 ? '' : 's'}, the uploaded files and every score. This cannot be undone.
        </ConfirmDialog>
      )}
    </div>
  )
}
