import { Dots, PageLoader } from '../components/Loader'
import { useMemo, useState } from 'react'
import { FileText, Search } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { downloadCsv, toCsv } from '../lib/csv'
import { useDebounced, useRanking } from '../lib/useRanking'
import { EmptyState, ParseBadges, StatusActions, StatusChip, ToastRegion, ViewResumeButton, WhyTip } from '../components/ui'
import FairnessCard from '../components/FairnessCard'
import JobPanel from '../components/JobPanel'
import { EDUCATION_LEVELS, educationLabel, type EducationLevel, type RankedCandidate, type RankingQuery, type ScoreStatus } from '../types'
import { weightsLine } from '../lib/weights'

type Filter = 'all' | Exclude<ScoreStatus, 'pending'>
type Sort = 'score-desc' | 'score-asc' | 'name' | 'skills'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'shortlisted', label: 'Shortlisted' },
  { key: 'under_review', label: 'Under review' },
  { key: 'rejected', label: 'Rejected' },
]

const SORTS: { key: Sort; label: string }[] = [
  { key: 'score-desc', label: 'Score, high to low' },
  { key: 'score-asc', label: 'Score, low to high' },
  { key: 'name', label: 'Name, A to Z' },
  { key: 'skills', label: 'Most skills matched' },
]

const PAGE_SIZE = 20
const MAX_COMPARE = 3

export default function RankingPage() {
  const { id = '' } = useParams()
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [skill, setSkill] = useState('')
  const [minScore, setMinScore] = useState('')
  const [maxScore, setMaxScore] = useState('')
  const [minYears, setMinYears] = useState('')
  const [maxYears, setMaxYears] = useState('')
  const [minEdu, setMinEdu] = useState<EducationLevel | ''>('')
  const [sort, setSort] = useState<Sort>('score-desc')
  const [pageAt, setPageAt] = useState({ key: '', page: 1 })
  const [selected, setSelected] = useState<string[]>([])

  // The server filters, sorts and cuts the list (FR5); this page asks for one page at a time. Typing waits until it pauses before
  // asking. A page number belongs to the filters it was chosen under, so changing any filter shows page 1 again.
  const typedKey = JSON.stringify({ q: search.trim(), minScore, maxScore, minYears, maxYears })
  const settledKey = useDebounced(typedKey)
  const typed = useMemo(() => JSON.parse(settledKey) as { q: string; minScore: string; maxScore: string; minYears: string; maxYears: string }, [settledKey])
  const filters = useMemo<RankingQuery>(
    () => ({ status: filter, sort, skill, minEdu, q: typed.q, minScore: typed.minScore, maxScore: typed.maxScore, minYears: typed.minYears, maxYears: typed.maxYears }),
    [filter, sort, skill, minEdu, typed],
  )
  const filtersKey = JSON.stringify(filters)
  // When the filters change, forget the old page for good (adjusting state while rendering, the pattern React documents for this),
  // so going back to an earlier filter set starts on page 1, not on a page chosen long ago.
  if (pageAt.key !== filtersKey) setPageAt({ key: filtersKey, page: 1 })
  const page = pageAt.key === filtersKey ? pageAt.page : 1
  const goToPage = (p: number) => setPageAt({ key: filtersKey, page: p })
  const query = useMemo<RankingQuery>(() => ({ ...filters, page, limit: PAGE_SIZE }), [filters, page])
  const { ranking, error, notice, active, setStatus, notify, changeWeights, reload } = useRanking(id, query)

  const candidates = ranking?.candidates
  const blind = ranking?.job.blindScreeningEnabled ?? false

  if (error && !ranking) {
    return (
      <div className="container-page py-12">
        <p role="alert" className="rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      </div>
    )
  }
  if (!ranking || !candidates) return <PageLoader label="Loading ranking" />

  const { job, processing } = ranking
  const failed = processing.filter((p) => p.parseStatus === 'failed')
  const { counts, total, pages } = ranking // counts sit under each tab for the whole job; total is how many match the filters
  const count = (f: Filter) => counts[f]
  const isEmpty = counts.all === 0 && active === 0 && failed.length === 0
  const firstShown = total === 0 ? 0 : (ranking.page - 1) * PAGE_SIZE + 1
  const lastShown = firstShown === 0 ? 0 : firstShown + candidates.length - 1
  const filtering = filter !== 'all' || search.trim() !== '' || skill !== '' || minScore !== '' || maxScore !== '' || minYears !== '' || maxYears !== '' || minEdu !== ''
  const clearFilters = () => {
    setFilter('all')
    setSearch('')
    setSkill('')
    setMinScore('')
    setMaxScore('')
    setMinYears('')
    setMaxYears('')
    setMinEdu('')
  }
  const uploadLink = (
    <Link to={`/jobs/${job._id}/upload`} className="btn btn-primary">
      {isEmpty ? 'Upload resumes' : 'Upload more resumes'}
    </Link>
  )

  const toggleSelect = (resumeId: string) =>
    setSelected((prev) => (prev.includes(resumeId) ? prev.filter((x) => x !== resumeId) : prev.length < MAX_COMPARE ? [...prev, resumeId] : prev))

  // An export covers every candidate that matches the filters, not only the page on screen, so it asks the server for all of them.
  const everyMatch = async (): Promise<RankedCandidate[] | null> => {
    try {
      return (await api.getRanking(id, filters)).candidates
    } catch {
      notify('Could not load the candidates to export.', 'bad')
      return null
    }
  }

  const exportCsv = async () => {
    const visible = await everyMatch()
    if (!visible) return
    const csv = toCsv(
      ['Rank', 'Candidate', 'Score', 'Skills coverage', 'Experience score', 'Education score', 'Text similarity', 'Skills matched', 'Matched skills', 'Missing skills', 'Experience (years)', 'Highest education', 'Email', 'Phone', 'Decision'],
      visible.map((c) => [
        c.rank,
        c.candidateName,
        c.overallScore,
        c.skillScore,
        c.experienceScore ?? '',
        c.educationScore ?? '',
        c.textScore,
        `${c.matchedSkills.length} of ${c.matchedSkills.length + c.missingSkills.length}`,
        c.matchedSkills.join('; '),
        c.missingSkills.join('; '),
        c.totalExperienceYears ?? '',
        educationLabel(c.highestEducation) ?? '',
        // The server already withholds contact details in blind jobs until a candidate is shortlisted.
        c.contact?.email ?? '',
        c.contact?.phone ?? '',
        c.status === 'pending' ? 'Unreviewed' : c.status.replace('_', ' '),
      ]),
    )
    const slug = job.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'job'
    downloadCsv(`${slug}-${filter === 'all' ? 'ranking' : filter}.csv`, csv)
    notify(`Exported ${visible.length} candidate${visible.length === 1 ? '' : 's'} to CSV.`, 'ok')
  }

  const exportPdf = async () => {
    const visible = await everyMatch()
    if (!visible) return
    const slug = job.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'job'
    const withEmail = visible.some((c) => c.contact?.email)
    const scope = filter === 'all' ? 'Ranking' : FILTERS.find((f) => f.key === filter)?.label ?? 'Ranking'
    try {
      const { downloadPdf } = await import('../lib/pdf')
      await downloadPdf({
        filename: `${slug}-${filter === 'all' ? 'ranking' : filter}.pdf`,
        title: `${job.title}: ${scope}`,
        subtitle: `${visible.length} candidate${visible.length === 1 ? '' : 's'} · ${weightsLine(job)}${
          job.blindScreeningEnabled ? ' · blind screening on' : ''
        } · ${new Date().toLocaleDateString()}`,
        header: ['Rank', 'Candidate', 'Score', 'Skills matched', 'Missing skills', 'Experience', 'Education', ...(withEmail ? ['Email'] : []), 'Decision'],
        rows: visible.map((c) => [
          c.rank,
          c.candidateName,
          c.overallScore,
          `${c.matchedSkills.length} of ${c.matchedSkills.length + c.missingSkills.length}`,
          c.missingSkills.join(', ') || 'None',
          c.totalExperienceYears !== null ? `${c.totalExperienceYears} yrs` : '-',
          educationLabel(c.highestEducation) ?? '-',
          // The server already withholds contact details in blind jobs until a candidate is shortlisted.
          ...(withEmail ? [c.contact?.email ?? ''] : []),
          c.status === 'pending' ? 'Unreviewed' : c.status.replace('_', ' '),
        ]),
      })
      notify(`Exported ${visible.length} candidate${visible.length === 1 ? '' : 's'} to PDF.`, 'ok')
    } catch {
      notify('Could not create the PDF.', 'bad')
    }
  }

  const removeFailed = async (resumeId: string) => {
    try {
      await api.deleteResume(resumeId)
      await reload()
      notify('Removed the unreadable file.', 'ok')
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not remove the file', 'bad')
    }
  }

  return (
    <div className="container-wide py-12">
      <Link to="/jobs" className="link text-sm">
        Back to jobs
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-xl font-medium">{job.title}</h1>
          <p className="mt-2 text-sm text-muted">
            {counts.all} ranked
            {job.blindScreeningEnabled && ' · blind screening on, names hidden'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link to={`/jobs/${job._id}/edit`} className="btn btn-secondary">
            Edit job
          </Link>
          {!isEmpty && (
            <Link to={`/jobs/${job._id}/analytics`} className="btn btn-secondary">
              Analytics
            </Link>
          )}
          {uploadLink}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {job.requiredSkills.map((s) => (
          <span key={s} className="chip">
            {s}
          </span>
        ))}
      </div>

      <JobPanel job={job} onWeightsChange={changeWeights} />

      {!isEmpty && <FairnessCard jobId={job._id} scoredCount={counts.all} />}

      {active > 0 && (
        <p role="status" className="mt-6 rounded-ui bg-gold-tint px-3 py-2 text-sm">
          <Dots small /> <span className="ml-2">Reading and scoring {active} resume{active === 1 ? '' : 's'}… this page updates on its own.</span>
        </p>
      )}

      {isEmpty && (
        <div className="mt-8">
          <EmptyState icon={FileText} title="No resumes scored yet" action={uploadLink}>
            Upload PDF or Word resumes for this job and they will appear here, best match first.
          </EmptyState>
        </div>
      )}

      {counts.all > 0 && (
        <>
          <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Filter by decision">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} className={`btn px-4 ${filter === f.key ? 'bg-navy text-white' : 'btn-secondary'}`}>
                {f.label} ({count(f.key)})
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1">
              <label htmlFor="search" className="field-label">
                Search
              </label>
              <div className="relative">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
                <input id="search" type="search" className="input pl-9" placeholder={blind ? 'Search by skill' : 'Search by name or skill'} value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
            <div>
              <label htmlFor="skill" className="field-label">
                Has skill
              </label>
              <select id="skill" className="input" value={skill} onChange={(e) => setSkill(e.target.value)}>
                <option value="">Any</option>
                {job.requiredSkills.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sort" className="field-label">
                Sort by
              </label>
              <select id="sort" className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                {SORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            {selected.length >= 2 ? (
              <Link to={`/jobs/${job._id}/compare?ids=${selected.join(',')}`} className="btn btn-secondary">
                Compare ({selected.length})
              </Link>
            ) : (
              <button type="button" className="btn btn-secondary" disabled title="Tick two or three candidates in the Compare column">
                Compare ({selected.length})
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={exportCsv} disabled={total === 0}>
              {filter === 'shortlisted' ? `Export shortlist CSV (${total})` : `Export CSV (${total})`}
            </button>
            <button type="button" className="btn btn-secondary" onClick={exportPdf} disabled={total === 0}>
              {filter === 'shortlisted' ? `Export shortlist PDF (${total})` : `Export PDF (${total})`}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">
            {filter === 'shortlisted'
              ? 'Exporting the shortlist only.'
              : `Exports all ${total} candidate${total === 1 ? '' : 's'} that match the filters (every page, not only this one), whatever the Compare ticks. To export only the people you shortlisted, open the Shortlisted tab first.`}
          </p>
          {error && (
            <p role="alert" className="mt-3 rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-end gap-3" role="group" aria-label="Score, experience and education filters">
            <div>
              <label htmlFor="min-score" className="field-label">
                Score
              </label>
              <div className="flex items-center gap-2">
                <input id="min-score" type="number" min={0} max={100} className="input w-24" placeholder="Min" value={minScore} onChange={(e) => setMinScore(e.target.value)} aria-label="Minimum score" />
                <span className="text-faint">to</span>
                <input type="number" min={0} max={100} className="input w-24" placeholder="Max" value={maxScore} onChange={(e) => setMaxScore(e.target.value)} aria-label="Maximum score" />
              </div>
            </div>
            <div>
              <label htmlFor="min-years" className="field-label">
                Experience (years)
              </label>
              <div className="flex items-center gap-2">
                <input id="min-years" type="number" min={0} step={0.5} className="input w-24" placeholder="Min" value={minYears} onChange={(e) => setMinYears(e.target.value)} aria-label="Minimum years of experience" />
                <span className="text-faint">to</span>
                <input type="number" min={0} step={0.5} className="input w-24" placeholder="Max" value={maxYears} onChange={(e) => setMaxYears(e.target.value)} aria-label="Maximum years of experience" />
              </div>
            </div>
            <div>
              <label htmlFor="min-edu" className="field-label">
                Education
              </label>
              <select id="min-edu" className="input" value={minEdu} onChange={(e) => setMinEdu(e.target.value as EducationLevel | '')}>
                <option value="">Any</option>
                {EDUCATION_LEVELS.filter((l) => l.value !== 'none').map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label} or higher
                  </option>
                ))}
              </select>
            </div>
            {filtering && (
              <button type="button" className="link cursor-pointer pb-3 text-sm" onClick={clearFilters}>
                Clear filters
              </button>
            )}
            <p className="pb-3 text-sm text-muted" role="status">
              {total === 0 ? 'No matches' : `Showing ${firstShown}–${lastShown} of ${total}`}
              {filtering && counts.all !== total ? ` (${counts.all} in this job)` : ''}
            </p>
          </div>

          <div className="card mt-4 overflow-x-auto">
            <table className="w-full min-w-[1100px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-faint">
                  <th scope="col" className="px-6 py-3 font-medium">Compare</th>
                  <th scope="col" className="px-6 py-3 font-medium">Rank</th>
                  <th scope="col" className="px-6 py-3 font-medium">Candidate</th>
                  <th scope="col" className="px-6 py-3 font-medium">Score</th>
                  <th scope="col" className="px-6 py-3 font-medium">Skills matched</th>
                  <th scope="col" className="px-6 py-3 font-medium">Experience</th>
                  <th scope="col" className="px-6 py-3 font-medium">Resume</th>
                  <th scope="col" className="px-6 py-3 font-medium">Decision</th>
                  <th scope="col" className="px-6 py-3 font-medium">Why</th>
                  <th scope="col" className="px-6 py-3 font-medium">
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {candidates.map((c) => {
                  const checked = selected.includes(c.resumeId)
                  return (
                    <tr key={c.scoreId} className="border-b border-line last:border-0">
                      <td className="px-6 py-4">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-navy"
                          checked={checked}
                          disabled={!checked && selected.length >= MAX_COMPARE}
                          onChange={() => toggleSelect(c.resumeId)}
                          aria-label={`Select ${c.candidateName} to compare`}
                        />
                      </td>
                      <td className="px-6 py-4 font-semibold">{c.rank}</td>
                      <td className="px-6 py-4">
                        <p className="font-medium">{c.candidateName}</p>
                        <p className="text-xs text-faint">{c.fileName}</p>
                        <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
                          {c.status !== 'pending' && <StatusChip status={c.status} />}
                          <ParseBadges candidate={c} />
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="rounded-ui bg-gold-tint px-2 py-1 text-base font-bold text-gold-ink">{c.overallScore}</span>
                      </td>
                      <td className="px-6 py-4 text-muted">
                        {c.matchedSkills.length} of {c.matchedSkills.length + c.missingSkills.length}
                      </td>
                      <td className="px-6 py-4 text-muted" title={c.experienceSource ?? 'No experience found'}>
                        {c.totalExperienceYears !== null ? `${c.totalExperienceYears} yrs` : <span className="text-faint">—</span>}
                      </td>
                      <td className="px-6 py-4">
                        <ViewResumeButton
                          resumeId={c.resumeId}
                          name={c.candidateName}
                          locked={job.blindScreeningEnabled && c.status !== 'shortlisted'}
                          onError={(m) => notify(m, 'bad')}
                          fileType={c.fileType}
                        />
                      </td>
                      <td className="px-6 py-4">
                        <StatusActions candidate={c} onChange={setStatus} />
                      </td>
                      <td className="px-6 py-4">
                        <WhyTip candidate={c} weights={job.scoringWeights} job={job} />
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Link to={`/jobs/${job._id}/candidates/${c.resumeId}`} className="link">
                          Details
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {candidates.length === 0 && (
              <div className="px-6 py-10 text-center text-sm text-muted">
                <p>{filtering ? 'No candidates match these filters.' : 'No candidates here yet.'}</p>
                {filtering && (
                  <button
                    type="button"
                    className="link mt-2 cursor-pointer"
                    onClick={clearFilters}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
          </div>

          {pages > 1 && (
            <nav className="mt-4 flex flex-wrap items-center justify-center gap-4 text-sm text-muted" aria-label="Pages of candidates">
              <button type="button" className="btn btn-secondary" onClick={() => goToPage(ranking.page - 1)} disabled={ranking.page <= 1}>
                Previous
              </button>
              <span role="status">
                Page {ranking.page} of {pages}
              </span>
              <button type="button" className="btn btn-secondary" onClick={() => goToPage(ranking.page + 1)} disabled={ranking.page >= pages}>
                Next
              </button>
            </nav>
          )}
        </>
      )}

      {failed.length > 0 && (
        <div className="mt-8">
          <h2 className="text-sm font-semibold">Could not be read ({failed.length})</h2>
          <ul className="mt-2 space-y-2 text-sm text-muted">
            {failed.map((f) => (
              <li key={f.resumeId} className="flex flex-wrap items-center gap-3">
                <span>
                  {f.fileName}
                  {f.error ? ` — ${f.error}` : ''}
                </span>
                <button type="button" className="link cursor-pointer" onClick={() => removeFailed(f.resumeId)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ToastRegion notice={notice} />
    </div>
  )
}
