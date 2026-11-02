import { PageLoader } from '../components/Loader'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import JobForm from '../components/JobForm'
import type { Job } from '../types'

export default function EditJob() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [job, setJob] = useState<Job | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .getJob(id)
      .then((r) => setJob(r.job))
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
  if (!job) return <PageLoader label="Loading job" />

  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-2xl">
        <Link to={`/jobs/${id}/ranking`} className="link text-sm">
          Back to ranking
        </Link>
        <h1 className="mt-4 font-heading text-xl font-medium">Edit job</h1>
        <JobForm
          mode="edit"
          initial={job}
          submitLabel="Save changes"
          cancelTo={`/jobs/${id}/ranking`}
          onSubmit={async (v) => {
            await api.updateJob(id, {
              title: v.title,
              description: v.description,
              department: v.department,
              minExperienceYears: v.minExperienceYears,
              minEducationLevel: v.minEducationLevel,
              educationRequirement: v.educationRequirement,
              requiredSkills: v.requiredSkills,
              blindScreeningEnabled: v.blindScreeningEnabled,
            })
            navigate(`/jobs/${id}/ranking`)
          }}
        />
      </div>
    </div>
  )
}
