import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import JobForm from '../components/JobForm'

export default function CreateJob() {
  const navigate = useNavigate()

  return (
    <div className="container-page py-12">
      <div className="mx-auto max-w-2xl">
        <Link to="/jobs" className="link text-sm">
          Back to jobs
        </Link>
        <h1 className="mt-4 font-heading text-xl font-medium">New job</h1>
        <p className="mt-2 text-sm text-muted">Resumes uploaded to this job are scored against what you enter here.</p>
        <JobForm
          mode="create"
          submitLabel="Create job"
          cancelTo="/jobs"
          onSubmit={async (v) => {
            const { job } = await api.createJob({
              title: v.title,
              description: v.description,
              department: v.department,
              minExperienceYears: v.minExperienceYears,
              minEducationLevel: v.minEducationLevel,
              educationRequirement: v.educationRequirement,
              requiredSkills: v.requiredSkills,
              scoringWeights: v.weights,
              blindScreeningEnabled: v.blindScreeningEnabled,
            })
            navigate(`/jobs/${job._id}/upload`)
          }}
        />
      </div>
    </div>
  )
}
