import { useState } from 'react'
import { educationLabel, requirementLines, type Job, type Weights } from '../types'
import WeightsEditor from './WeightsEditor'

export default function JobPanel({ job, onWeightsChange }: { job: Job; onWeightsChange: (weights: Weights) => void }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <section className="card mt-8 grid gap-8 p-6 md:grid-cols-2" aria-labelledby="job-panel-heading">
      <div>
        <h2 id="job-panel-heading" className="font-heading text-lg font-semibold">
          Job description
        </h2>
        <p className={`mt-3 whitespace-pre-wrap text-sm text-muted ${expanded ? '' : 'line-clamp-6'}`}>{job.description}</p>
        <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="link mt-3 cursor-pointer text-sm">
          {expanded ? 'Show less' : 'Show full description'}
        </button>
        {(requirementLines(job).length > 0 || job.educationRequirement) && (
          <dl className="mt-6 space-y-1 border-t border-line pt-4 text-sm">
            {job.department && (
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-muted">Department</dt>
                <dd>{job.department}</dd>
              </div>
            )}
            {!!job.minExperienceYears && (
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-muted">Experience</dt>
                <dd>{job.minExperienceYears}+ years</dd>
              </div>
            )}
            {(job.minEducationLevel !== 'none' || job.educationRequirement) && (
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-muted">Education</dt>
                <dd>{job.educationRequirement || `${educationLabel(job.minEducationLevel)} or higher`}</dd>
              </div>
            )}
          </dl>
        )}
      </div>

      <div>
        <h2 className="font-heading text-lg font-semibold">Scoring weights</h2>
        <p className="mt-3 text-sm text-muted">Move a slider to change how much each part counts. Candidates are re-ranked straight away and the weights are saved to this job.</p>
        <div className="mt-4">
          <WeightsEditor weights={job.scoringWeights} job={job} onChange={onWeightsChange} idPrefix="live-w" />
        </div>
      </div>
    </section>
  )
}
