import { PageLoader } from '../components/Loader'
import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../lib/api'
import { EmptyState } from '../components/ui'
import type { AdminStats } from '../types'

const tick = { fontSize: 12, fill: 'var(--color-muted)' }
const axisLine = { stroke: 'var(--color-line)' }
const tooltipStyle = {
  background: 'var(--color-white)',
  border: '1px solid var(--color-line)',
  borderRadius: 'var(--radius-ui)',
  boxShadow: 'var(--shadow-hair)',
  fontSize: 12,
  color: 'var(--color-navy)',
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const formatDuration = (ms: number | null) => (ms === null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`)
const shortDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })

function Stat({ label, value, hint }: { label: string; value: string | number; hint: string }) {
  return (
    <div className="card flex flex-col p-6">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-2 font-heading text-2xl font-medium leading-none">{value}</dd>
      <p className="mt-2 text-xs text-faint">{hint}</p>
    </div>
  )
}

export default function AdminOverview() {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getAdminStats()
      .then(setStats)
      .catch((e: Error) => setError(e.message))
  }, [])

  if (error) {
    return (
      <div className="container-page py-12">
        <p role="alert" className="rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      </div>
    )
  }
  if (!stats) return <PageLoader label="Loading overview" />

  const { users, jobs, resumes, scores, processing, daily, topRecruiters } = stats
  const quiet = jobs.total === 0 && resumes.total === 0 && processing.scoringRuns === 0
  const chartSummary = `Activity over the last ${daily.length} days: ${daily.map((d) => `${shortDate(d.date)} ${d.uploads} uploads and ${d.scoringRuns} scoring runs`).join(', ')}`

  return (
    <div className="container-page py-12">
      <h1 className="font-heading text-xl font-medium">Overview</h1>
      <p className="mt-2 text-sm text-muted">System-wide usage across every recruiter account.</p>

      <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={users.total} hint={`${plural(users.recruiters, 'recruiter')} · ${plural(users.admins, 'admin')} · ${users.deactivated} deactivated`} />
        <Stat label="Jobs" value={jobs.total} hint={`${jobs.blindScreening} with blind screening`} />
        <Stat label="Resumes" value={resumes.total} hint={`${resumes.parsed} scored · ${resumes.pending} waiting · ${resumes.failed} failed`} />
        <Stat label="Average score" value={scores.averageScore ?? '—'} hint={`${scores.shortlisted} shortlisted · ${scores.rejected} rejected`} />
      </dl>

      {quiet ? (
        <div className="mt-8">
          <EmptyState icon={Activity} title="No activity yet">
            Usage appears here once recruiters create jobs and upload resumes.
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="card mt-6 p-6" aria-labelledby="perf-heading">
            <h2 id="perf-heading" className="font-heading text-lg font-semibold">
              Scoring performance
            </h2>
            <p className="mt-2 text-sm text-muted">Measured from the audit log: how long each resume took from upload to a finished score.</p>
            <dl className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs text-faint">Average per resume</dt>
                <dd className="mt-1 font-heading text-xl font-medium">{formatDuration(processing.averageMs)}</dd>
              </div>
              <div>
                <dt className="text-xs text-faint">Slowest</dt>
                <dd className="mt-1 font-heading text-xl font-medium">{formatDuration(processing.slowestMs)}</dd>
              </div>
              <div>
                <dt className="text-xs text-faint">Scoring runs</dt>
                <dd className="mt-1 font-heading text-xl font-medium">{processing.scoringRuns}</dd>
              </div>
              <div>
                <dt className="text-xs text-faint">Failure rate</dt>
                <dd className="mt-1 font-heading text-xl font-medium">{processing.failureRate === null ? '—' : `${processing.failureRate}%`}</dd>
                <p className="text-xs text-faint">{processing.failedRuns} failed</p>
              </div>
            </dl>
            <p className="mt-4 text-xs text-faint">Target from the product spec: under 5 seconds per resume. Runs are counted from when audit logging began.</p>
          </section>

          <section className="card mt-6 p-6" aria-labelledby="activity-heading">
            <h2 id="activity-heading" className="font-heading text-lg font-semibold">
              Activity, last {daily.length} days
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-navy" aria-hidden /> Resumes uploaded
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-gold" aria-hidden /> Scoring runs
              </span>
              <span className="text-xs text-faint">Days are in UTC.</span>
            </p>
            <div className="mt-6 h-64" role="img" aria-label={chartSummary}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="date" tickFormatter={shortDate} tick={tick} axisLine={axisLine} tickLine={false} interval={1} />
                  <YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} width={28} />
                  <Tooltip cursor={{ fill: 'var(--color-paper)' }} contentStyle={tooltipStyle} labelFormatter={(d) => shortDate(String(d))} />
                  <Bar isAnimationActive={false} dataKey="uploads" name="Resumes uploaded" fill="var(--color-navy)" maxBarSize={18} />
                  <Bar isAnimationActive={false} dataKey="scoringRuns" name="Scoring runs" fill="var(--color-gold)" maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="card mt-6 overflow-x-auto" aria-labelledby="top-heading">
            <h2 id="top-heading" className="px-6 pt-6 font-heading text-lg font-semibold">
              Most active recruiters
            </h2>
            {topRecruiters.length === 0 ? (
              <p className="px-6 py-6 text-sm text-muted">No recruiter has created a job yet.</p>
            ) : (
              <table className="mt-3 w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="border-y border-line text-xs text-faint">
                    <th scope="col" className="px-6 py-3 font-medium">Recruiter</th>
                    <th scope="col" className="px-6 py-3 font-medium">Jobs</th>
                    <th scope="col" className="px-6 py-3 font-medium">Resumes</th>
                  </tr>
                </thead>
                <tbody>
                  {topRecruiters.map((r) => (
                    <tr key={r.id} className="border-b border-line last:border-0">
                      <td className="px-6 py-4">
                        <p className="font-medium">
                          {r.name}
                          {!r.isActive && <span className="chip chip-bad ml-2">Deactivated</span>}
                        </p>
                        <p className="text-xs text-faint">{r.email}</p>
                      </td>
                      <td className="px-6 py-4">{r.jobs}</td>
                      <td className="px-6 py-4">{r.resumes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  )
}
