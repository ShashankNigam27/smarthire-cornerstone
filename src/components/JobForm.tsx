import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { EDUCATION_LEVELS, educationLabel, type EducationLevel, type Job, type Weights } from '../types'
import { RECOMMENDED } from '../lib/weights'
import WeightsEditor from './WeightsEditor'

export interface JobFormValues {
  title: string
  description: string
  department: string
  minExperienceYears: number
  minEducationLevel: EducationLevel
  educationRequirement: string
  requiredSkills: string[]
  blindScreeningEnabled: boolean
  weights: Weights
}

export default function JobForm({
  mode,
  initial,
  submitLabel,
  cancelTo,
  onSubmit,
}: {
  mode: 'create' | 'edit'
  initial?: Job
  submitLabel: string
  cancelTo: string
  onSubmit: (values: JobFormValues) => Promise<void>
}) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [skills, setSkills] = useState<string[]>(initial?.requiredSkills ?? [])
  const [skillInput, setSkillInput] = useState('')
  const [weights, setWeights] = useState<Weights>(initial?.scoringWeights ?? { ...RECOMMENDED })
  const [blind, setBlind] = useState(initial?.blindScreeningEnabled ?? false)
  const [department, setDepartment] = useState(initial?.department ?? '')
  const [minYears, setMinYears] = useState(initial?.minExperienceYears ? String(initial.minExperienceYears) : '')
  const [minLevel, setMinLevel] = useState<EducationLevel>(initial?.minEducationLevel ?? 'none')
  const [educationText, setEducationText] = useState(initial?.educationRequirement ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [extracting, setExtracting] = useState(false)
  const [extractNote, setExtractNote] = useState('')

  // Reads the pasted description and fills in what it can find. Everything stays editable, nothing is saved until the form is submitted.
  const extract = async () => {
    setError('')
    setExtractNote('')
    setExtracting(true)
    try {
      const found = await api.extractRequirements(description)
      const added = found.skills.filter((s) => !skills.some((x) => x.toLowerCase() === s.toLowerCase()))
      setSkills((prev) => [...prev, ...added])
      if (found.minExperienceYears !== null) setMinYears(String(found.minExperienceYears))
      if (found.minEducationLevel !== 'none') setMinLevel(found.minEducationLevel)
      if (found.educationRequirement) setEducationText(found.educationRequirement)

      const parts = [
        found.skills.length ? `${found.skills.length} skill${found.skills.length === 1 ? '' : 's'} (${added.length} new)` : 'no known skills',
        found.minExperienceYears !== null ? `${found.minExperienceYears}+ years of experience` : 'no minimum experience',
        found.minEducationLevel !== 'none' ? `${educationLabel(found.minEducationLevel)} minimum` : found.educationRequirement ? 'an education note' : 'no education requirement',
      ]
      setExtractNote(`Found ${parts.join(', ')}. Check them below and edit anything that looks wrong.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the description')
    } finally {
      setExtracting(false)
    }
  }

  const addSkill = () => {
    const parts = skillInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length === 0) return
    setSkills((prev) => {
      const next = [...prev]
      parts.forEach((p) => {
        if (!next.some((s) => s.toLowerCase() === p.toLowerCase())) next.push(p)
      })
      return next
    })
    setSkillInput('')
  }

  const onSkillKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      addSkill()
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!title.trim() || !description.trim()) return setError('Add a job title and a job description.')
    if (skills.length === 0) return setError('Add at least one required skill.')
    const years = minYears.trim() === '' ? 0 : Number(minYears)
    if (!Number.isFinite(years) || years < 0 || years > 50) return setError('Minimum experience must be a number from 0 to 50 years.')
    setBusy(true)
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        department: department.trim(),
        minExperienceYears: years,
        minEducationLevel: minLevel,
        educationRequirement: educationText.trim(),
        requiredSkills: skills,
        blindScreeningEnabled: blind,
        weights,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="card mt-8 space-y-6 p-6" noValidate>
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="title" className="field-label">
            Job title
          </label>
          <input id="title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Senior Data Analyst" required />
        </div>
        <div>
          <label htmlFor="department" className="field-label">
            Department <span className="font-normal text-faint">(optional)</span>
          </label>
          <input id="department" className="input" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Analytics" maxLength={100} />
        </div>
      </div>

      <div>
        <label htmlFor="jd" className="field-label">
          Job description
        </label>
        <textarea
          id="jd"
          className="input min-h-44 resize-y"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Paste the full job description here."
          required
        />
        <p className="field-hint">The whole text is compared against each resume for the similarity score.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-secondary" onClick={extract} disabled={extracting || description.trim().length < 20}>
            {extracting ? 'Reading…' : 'Extract requirements from description'}
          </button>
          {extractNote && (
            <p role="status" className="text-sm text-muted">
              {extractNote}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="min-years" className="field-label">
            Minimum experience <span className="font-normal text-faint">(years)</span>
          </label>
          <input id="min-years" type="number" min={0} max={50} step={0.5} className="input" value={minYears} onChange={(e) => setMinYears(e.target.value)} placeholder="0" />
        </div>
        <div>
          <label htmlFor="min-level" className="field-label">
            Minimum education
          </label>
          <select id="min-level" className="input" value={minLevel} onChange={(e) => setMinLevel(e.target.value as EducationLevel)}>
            {EDUCATION_LEVELS.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="edu-text" className="field-label">
            Education details <span className="font-normal text-faint">(optional)</span>
          </label>
          <input id="edu-text" className="input" value={educationText} onChange={(e) => setEducationText(e.target.value)} placeholder="Bachelor's degree in Computer Science or a related field" maxLength={200} />
          <p className="field-hint">
            The minimum experience and education feed the score through the experience and education weights below. Without a minimum, that part is left out and its weight goes to the others.
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="skills" className="field-label">
          Required skills
        </label>
        <div className="flex gap-2">
          <input id="skills" className="input" value={skillInput} onChange={(e) => setSkillInput(e.target.value)} onKeyDown={onSkillKey} placeholder="Python, SQL, Power BI" />
          <button type="button" className="btn btn-secondary" onClick={addSkill}>
            Add
          </button>
        </div>
        <p className="field-hint">Press Enter or comma to add. Each skill counts toward the skills score.</p>
        {skills.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {skills.map((s) => (
              <li key={s} className="chip">
                {s}
                <button
                  type="button"
                  aria-label={`Remove ${s}`}
                  className="cursor-pointer text-faint t-ui hover:text-navy"
                  onClick={() => setSkills((prev) => prev.filter((x) => x !== s))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {mode === 'create' ? (
        <fieldset>
          <legend className="field-label">Scoring weights</legend>
          <WeightsEditor weights={weights} job={{ minExperienceYears: Number(minYears) || 0, minEducationLevel: minLevel }} onChange={setWeights} idPrefix="create-w" />
          <p className="field-hint">You can change these any time from the ranking page.</p>
        </fieldset>
      ) : (
        <p className="text-sm text-muted">Scoring weights are changed live on the ranking page.</p>
      )}

      <div className="flex items-start gap-3">
        <input id="blind" type="checkbox" checked={blind} onChange={(e) => setBlind(e.target.checked)} className="mt-1 h-4 w-4 accent-navy" />
        <label htmlFor="blind" className="text-sm">
          <span className="font-medium">Blind screening</span>
          <span className="block text-muted">Show candidates as “Candidate #N” in the ranking instead of by name.</span>
        </label>
      </div>

      {mode === 'edit' && (
        <p className="rounded-ui bg-gold-tint px-3 py-2 text-sm">
          Changing the description, required skills or blind screening re-scores every resume in this job. Changing the minimum experience or education updates the totals straight away. Shortlist and reject decisions are kept.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}

      <div className="flex items-center gap-4">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : submitLabel}
        </button>
        <Link to={cancelTo} className="btn btn-ghost">
          Cancel
        </Link>
      </div>
    </form>
  )
}
