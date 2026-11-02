import { PageLoader } from '../components/Loader'
import { useEffect, useState, type ReactNode } from 'react'
import { BarChart3 } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../lib/api'
import { EmptyState } from '../components/ui'
import type { Analytics } from '../types'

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

function ChartCard({ title, caption, summary, height, children }: { title: string; caption: string; summary: string; height: number; children: ReactNode }) {
  return (
    <section className="card p-6">
      <h2 className="font-heading text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted">{caption}</p>
      <div className="mt-6" style={{ height }} role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%">
          {children as never}
        </ResponsiveContainer>
      </div>
    </section>
  )
}

export default function AnalyticsPage() {
  const { id = '' } = useParams()
  const [data, setData] = useState<Analytics | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getAnalytics(id)
      .then(setData)
      .catch((e: Error) => setError(e.message))
  }, [id])

  if (error) {
    return (
      <div className="container-page py-12">
        <p role="alert" className="rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      </div>
    )
  }
  if (!data) return <PageLoader label="Loading analytics" />

  const { funnel, scoreDistribution, skillFrequency, scoredCount, minScoredForCharts } = data
  const funnelData = [
    { stage: 'Uploaded', count: funnel.uploaded },
    { stage: 'Parsed', count: funnel.parsed },
    { stage: 'Scored', count: funnel.scored },
    { stage: 'Shortlisted', count: funnel.shortlisted },
  ]
  const enough = scoredCount >= minScoredForCharts

  return (
    <div className="container-page py-12">
      <Link to={`/jobs/${id}/ranking`} className="link text-sm">
        Back to ranking
      </Link>
      <div className="mt-4">
        <h1 className="font-heading text-xl font-medium">Analytics</h1>
        <p className="mt-2 text-sm text-muted">{data.job.title}</p>
      </div>

      {funnel.uploaded === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={BarChart3}
            title="Nothing to chart yet"
            action={
              <Link to={`/jobs/${id}/upload`} className="btn btn-primary">
                Upload resumes
              </Link>
            }
          >
            Charts are built from this job&apos;s uploaded and scored resumes.
          </EmptyState>
        </div>
      ) : (
        <div className="mt-8 space-y-6">
          <ChartCard
            title="Pipeline"
            caption={`${funnel.uploaded} uploaded, ${funnel.parsed} parsed, ${funnel.scored} scored, ${funnel.shortlisted} shortlisted${funnel.failed ? `, ${funnel.failed} could not be read` : ''}.`}
            summary={`Pipeline funnel: ${funnelData.map((d) => `${d.stage} ${d.count}`).join(', ')}`}
            height={200}
          >
            <BarChart data={funnelData} layout="vertical" margin={{ left: 8, right: 32 }}>
              <XAxis type="number" hide domain={[0, Math.max(funnel.uploaded, 1)]} />
              <YAxis type="category" dataKey="stage" width={96} tick={tick} axisLine={axisLine} tickLine={false} />
              <Tooltip cursor={{ fill: 'var(--color-paper)' }} contentStyle={tooltipStyle} formatter={(v) => [v, 'Resumes']} />
              <Bar isAnimationActive={false} dataKey="count" barSize={22}>
                {funnelData.map((d) => (
                  <Cell key={d.stage} fill={d.stage === 'Shortlisted' ? 'var(--color-gold)' : 'var(--color-navy)'} />
                ))}
                <LabelList dataKey="count" position="right" style={{ fontSize: 12, fill: 'var(--color-navy)', fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ChartCard>

          {enough ? (
            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard
                title="Score distribution"
                caption={`How the ${scoredCount} scored candidates spread across score ranges.`}
                summary={`Score distribution: ${scoreDistribution.map((d) => `${d.label} has ${d.count}`).join(', ')}`}
                height={260}
              >
                <BarChart data={scoreDistribution} margin={{ top: 16, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="label" tick={tick} axisLine={axisLine} tickLine={false} />
                  <YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} width={28} />
                  <Tooltip cursor={{ fill: 'var(--color-paper)' }} contentStyle={tooltipStyle} formatter={(v) => [v, 'Candidates']} />
                  <Bar isAnimationActive={false} dataKey="count" fill="var(--color-navy)" maxBarSize={48}>
                    <LabelList dataKey="count" position="top" style={{ fontSize: 12, fill: 'var(--color-navy)', fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ChartCard>

              <ChartCard
                title="Required skills found"
                caption="How many scored candidates have each required skill."
                summary={`Skills found across ${scoredCount} candidates: ${skillFrequency.map((s) => `${s.skill} ${s.count}`).join(', ')}`}
                height={Math.max(220, skillFrequency.length * 40 + 24)}
              >
                <BarChart data={skillFrequency} layout="vertical" margin={{ left: 8, right: 32 }}>
                  <XAxis type="number" hide domain={[0, scoredCount]} />
                  <YAxis type="category" dataKey="skill" width={96} tick={tick} axisLine={axisLine} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: 'var(--color-paper)' }}
                    contentStyle={tooltipStyle}
                    formatter={(v) => [`${v} of ${scoredCount}`, 'Candidates']}
                  />
                  <Bar isAnimationActive={false} dataKey="count" fill="var(--color-navy)" barSize={18}>
                    <LabelList dataKey="count" position="right" style={{ fontSize: 12, fill: 'var(--color-navy)', fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ChartCard>
            </div>
          ) : (
            <EmptyState icon={BarChart3} title="Not enough scored resumes for these charts">
              Score and skill charts appear once at least {minScoredForCharts} resumes are scored. This job has {scoredCount}.
            </EmptyState>
          )}
        </div>
      )}
    </div>
  )
}
