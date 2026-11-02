import { PageLoader } from '../components/Loader'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useRanking } from '../lib/useRanking'
import { EducationList, ExperienceList, FitLine, ParseBadges, StatusActions, StatusChip, ToastRegion, ViewResumeButton } from '../components/ui'
import { educationFit, experienceFit } from '../types'
import { weightsLine } from '../lib/weights'

const LABEL_W = 220
const COL_W = 480

export default function ComparePage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const wanted = (params.get('ids') ?? '').split(',').filter(Boolean)
  // Only the candidates being compared are loaded, not the whole job.
  const { ranking, error, notice, setStatus, notify } = useRanking(id, { ids: wanted })
  const back = (
    <Link to={`/jobs/${id}/ranking`} className="link text-sm">
      Back to ranking
    </Link>
  )

  if (error && !ranking) {
    return (
      <div className="container-page py-12">
        <p role="alert" className="rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      </div>
    )
  }
  if (!ranking) return <PageLoader label="Loading candidates" />

  const picked = ranking.candidates.filter((c) => wanted.includes(c.resumeId)).sort((a, b) => a.rank - b.rank)
  const missing = wanted.length - picked.length
  const { job } = ranking

  if (picked.length < 2) {
    return (
      <div className="container-page py-12">
        {back}
        <p className="mt-6 text-sm text-muted">Pick at least two scored candidates in the ranking to compare them.</p>
      </div>
    )
  }

  const best = Math.max(...picked.map((c) => c.overallScore))
  const expNeeded = !!job.minExperienceYears
  const eduNeeded = !!job.minEducationLevel && job.minEducationLevel !== 'none'
  const label = 'px-6 py-4 text-left text-xs font-medium text-faint align-top whitespace-nowrap'

  return (
    <div className="container-wide py-12">
      <div className="mx-auto" style={{ maxWidth: LABEL_W + picked.length * COL_W }}>
      {back}
      <h1 className="mt-4 font-heading text-xl font-medium">Compare candidates</h1>
      <p className="mt-2 text-sm text-muted">
        {job.title} · {weightsLine(job)}
      </p>
      {missing > 0 && <p className="mt-3 text-sm text-muted">{missing} selected candidate{missing === 1 ? ' is' : 's are'} no longer available.</p>}

      <div className="card mt-8 overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-sm" style={{ minWidth: LABEL_W + picked.length * 260 }}>
          <colgroup>
            <col style={{ width: LABEL_W }} />
            {picked.map((c) => (
              <col key={c.resumeId} />
            ))}
          </colgroup>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className={label}>
                <span className="sr-only">Measure</span>
              </th>
              {picked.map((c) => (
                <th key={c.resumeId} scope="col" className="px-6 py-4 text-left align-top">
                  <p className="text-xs font-medium text-faint">Rank {c.rank}</p>
                  <Link to={`/jobs/${job._id}/candidates/${c.resumeId}`} className="link font-heading text-lg font-semibold">
                    {c.candidateName}
                  </Link>
                  <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
                    {c.status !== 'pending' && <StatusChip status={c.status} />}
                    <ParseBadges candidate={c} />
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line">
              <th scope="row" className={label}>Overall score</th>
              {picked.map((c) => (
                <td key={c.resumeId} className="px-6 py-4">
                  <span className={`rounded-ui px-2 py-1 text-base font-bold ${c.overallScore === best ? 'bg-gold-tint text-gold-ink' : 'bg-paper text-navy'}`}>{c.overallScore}</span>
                  {c.overallScore === best && <span className="ml-2 text-xs text-muted">highest</span>}
                </td>
              ))}
            </tr>
            <tr className="border-b border-line">
              <th scope="row" className={label}>Skills coverage</th>
              {picked.map((c) => (
                <td key={c.resumeId} className="px-6 py-4">
                  {c.skillScore}
                </td>
              ))}
            </tr>
            {expNeeded && (
              <tr className="border-b border-line">
                <th scope="row" className={label}>Experience score</th>
                {picked.map((c) => (
                  <td key={c.resumeId} className="px-6 py-4">
                    {c.experienceScore ?? <span className="text-faint">-</span>}
                  </td>
                ))}
              </tr>
            )}
            {eduNeeded && (
              <tr className="border-b border-line">
                <th scope="row" className={label}>Education score</th>
                {picked.map((c) => (
                  <td key={c.resumeId} className="px-6 py-4">
                    {c.educationScore ?? <span className="text-faint">-</span>}
                  </td>
                ))}
              </tr>
            )}
            <tr className="border-b border-line">
              <th scope="row" className={label}>Text similarity</th>
              {picked.map((c) => (
                <td key={c.resumeId} className="px-6 py-4">
                  {c.textScore}
                  <span className="ml-2 text-xs text-faint">{c.semanticScore !== null ? `keywords ${c.lexicalScore ?? '-'} · meaning ${c.semanticScore}` : 'keywords only'}</span>
                </td>
              ))}
            </tr>

            {job.requiredSkills.map((skill) => (
              <tr key={skill} className="border-b border-line">
                <th scope="row" className={label}>{skill}</th>
                {picked.map((c) => (
                  <td key={c.resumeId} className="px-6 py-4">
                    {c.matchedSkills.includes(skill) ? <span className="chip chip-ok">✓ Has</span> : <span className="chip chip-bad">✕ Missing</span>}
                  </td>
                ))}
              </tr>
            ))}

            <tr className="border-b border-line">
              <th scope="row" className={label}>Education</th>
              {picked.map((c) => (
                <td key={c.resumeId} className="px-6 py-4 align-top text-muted">
                  {c.educationDetails.length ? (
                    <EducationList entries={c.educationDetails} />
                  ) : c.education.length ? (
                    c.education.map((e) => <p key={e}>{e}</p>)
                  ) : (
                    <span className="text-faint">None found</span>
                  )}
                  {eduNeeded && (
                    <dl className="mt-2">
                      <FitLine label="Minimum" fit={educationFit(job, c.highestEducation)} />
                    </dl>
                  )}
                </td>
              ))}
            </tr>
            <tr className="border-b border-line">
              <th scope="row" className={label}>Experience</th>
              {picked.map((c) => (
                <td key={c.resumeId} className="px-6 py-4 align-top text-muted">
                  {c.totalExperienceYears !== null && <p className="font-medium text-navy">About {c.totalExperienceYears} years</p>}
                  {c.experienceDetails.length ? (
                    <ExperienceList entries={c.experienceDetails} />
                  ) : c.experience.length ? (
                    c.experience.map((e) => <p key={e}>{e}</p>)
                  ) : (
                    <span className="text-faint">None found</span>
                  )}
                  {expNeeded && (
                    <dl className="mt-2">
                      <FitLine label="Minimum" fit={experienceFit(job, c.totalExperienceYears)} />
                    </dl>
                  )}
                </td>
              ))}
            </tr>
            {picked.some((c) => c.certifications.length > 0) && (
              <tr className="border-b border-line">
                <th scope="row" className={label}>Certifications</th>
                {picked.map((c) => (
                  <td key={c.resumeId} className="px-6 py-4 align-top text-muted">
                    {c.certifications.length ? c.certifications.map((x) => <p key={x}>{x}</p>) : <span className="text-faint">None found</span>}
                  </td>
                ))}
              </tr>
            )}
            {picked.some((c) => c.contact) && (
              <tr className="border-b border-line">
                <th scope="row" className={label}>Contact</th>
                {picked.map((c) => (
                  <td key={c.resumeId} className="px-6 py-4 align-top text-muted">
                    {c.contact && (c.contact.email || c.contact.phone) ? (
                      <>
                        {c.contact.email && <p>{c.contact.email}</p>}
                        {c.contact.phone && <p>{c.contact.phone}</p>}
                      </>
                    ) : (
                      <span className="text-faint">{job.blindScreeningEnabled && c.status !== 'shortlisted' ? 'Hidden until shortlisted' : 'None found'}</span>
                    )}
                  </td>
                ))}
              </tr>
            )}
            <tr className="border-b border-line">
              <th scope="row" className={label}>Resume</th>
              {picked.map((c) => (
                <td key={c.resumeId} className="px-6 py-4">
                  <ViewResumeButton
                    resumeId={c.resumeId}
                    name={c.candidateName}
                    locked={job.blindScreeningEnabled && c.status !== 'shortlisted'}
                    onError={(m) => notify(m, 'bad')}
                    label={c.fileType === 'docx' ? 'Download' : 'View'}
                    fileType={c.fileType}
                  />
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row" className={label}>Decision</th>
              {picked.map((c) => (
                <td key={c.resumeId} className="px-6 py-4">
                  <StatusActions candidate={c} onChange={setStatus} />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      </div>

      <ToastRegion notice={notice} />
    </div>
  )
}
