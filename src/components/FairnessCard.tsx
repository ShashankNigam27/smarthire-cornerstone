import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import type { FairnessScore } from '../types'

const FIELD_LABEL: Record<string, string> = {
  name: 'Name',
  email: 'Email',
  phone: 'Phone',
  filename: 'Filename',
  photo: 'Photo',
  gender: 'Gender terms',
  age: 'Age details',
  institution: 'School names',
}

export default function FairnessCard({ jobId, scoredCount }: { jobId: string; scoredCount: number }) {
  const [data, setData] = useState<FairnessScore | null>(null)

  useEffect(() => {
    api
      .getFairness(jobId)
      .then(setData)
      .catch(() => setData(null))
  }, [jobId, scoredCount])

  if (!data) return null

  return (
    <section className="card mt-6 p-6" aria-labelledby="fairness-heading">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="max-w-xl">
          <h2 id="fairness-heading" className="font-heading text-lg font-semibold">
            Blind screening check
          </h2>
          {!data.blindScreeningEnabled ? (
            <p className="mt-2 text-sm text-muted">
              Blind screening is off for this job. Names, contact details, gender terms, age details and school names in each resume are part of the text that gets scored.
            </p>
          ) : data.percentExcluded === null ? (
            <p className="mt-2 text-sm text-muted">Blind screening is on. This check appears once resumes have been processed.</p>
          ) : (
            <p className="mt-2 text-sm text-muted">
              Across {data.resumesChecked} resume{data.resumesChecked === 1 ? '' : 's'}, {data.fieldsExcluded} of {data.fieldsDetected} identity fields the parser found were removed
              before scoring.
            </p>
          )}
        </div>
        {data.blindScreeningEnabled && data.percentExcluded !== null && (
          <div className="text-right">
            <p className="font-heading text-2xl font-medium">{data.percentExcluded}%</p>
            <p className="text-xs text-faint">of identity fields excluded</p>
          </div>
        )}
      </div>

      {data.blindScreeningEnabled && data.percentExcluded !== null && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {data.coveredFields.filter((f) => data.byField[f].detected > 0).map((f) => (
            <li key={f} className="chip">
              {FIELD_LABEL[f] ?? f}: {data.byField[f].excluded} of {data.byField[f].detected}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-xs text-faint">
        This is a screening-process indicator, not a bias audit. It does not measure whether outcomes are fair. It covers name, email, phone, filename, photo, gender-coded terms, age details and
        school names, and only where the parser found them. Employers, graduation years, other people&apos;s names, and anything the patterns missed are not covered. A photo is never read by the
        scorer, which only receives text, and a photo inside a scanned page cannot be detected.
      </p>
    </section>
  )
}
