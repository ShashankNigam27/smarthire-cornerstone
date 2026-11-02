import type { AdminStats, AiExplanation, AiQuestions, AiStatus, AdminUser, Analytics, AuditPage, EducationLevel, ExtractedRequirements, FairnessScore, Job, JobStats, Ranking, RankingQuery, ScoreStatus, UploadedResumeStatus, User, UserRole, Weights } from '../types'

export interface JobRequirements {
  department: string
  minExperienceYears: number
  minEducationLevel: EducationLevel
  educationRequirement: string
}

const TOKEN_KEY = 'smarthire_token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = tokenStore.get()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')

  const res = await fetch(`/api${path}`, { ...init, headers })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(body.error || `Request failed (${res.status})`, res.status)
  return body as T
}

export const api = {
  signup: (data: { name: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/auth/signup', { method: 'POST', body: JSON.stringify({ ...data, role: 'recruiter' }) }),
  login: (data: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  me: () => request<{ user: User }>('/auth/me'),

  listJobs: () => request<{ jobs: Job[]; stats: JobStats }>('/jobs'),
  getJob: (id: string) => request<{ job: Job }>(`/jobs/${id}`),
  createJob: (
    data: JobRequirements & {
      title: string
      description: string
      requiredSkills: string[]
      scoringWeights: Weights
      blindScreeningEnabled: boolean
    },
  ) => request<{ job: Job }>('/jobs', { method: 'POST', body: JSON.stringify(data) }),

  updateJob: (id: string, data: JobRequirements & { title: string; description: string; requiredSkills: string[]; blindScreeningEnabled: boolean }) =>
    request<{ job: Job; rescoring: number }>(`/jobs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  extractRequirements: (description: string) =>
    request<ExtractedRequirements>('/jobs/extract-requirements', { method: 'POST', body: JSON.stringify({ description }) }),
  listResumeStatuses: (jobId: string, ids: string[]) => request<{ resumes: UploadedResumeStatus[] }>(`/jobs/${jobId}/resumes?ids=${ids.join(',')}`),
  deleteJob: (id: string) => request<{ deleted: boolean; resumesRemoved: number }>(`/jobs/${id}`, { method: 'DELETE' }),
  deleteResume: (id: string) => request<{ deleted: boolean }>(`/resumes/${id}`, { method: 'DELETE' }),

  uploadResumes: (jobId: string, files: File[]) => {
    const form = new FormData()
    files.forEach((f) => form.append('resumes', f))
    return request<{ uploaded: number; resumes: { id: string }[] }>(`/jobs/${jobId}/resumes`, { method: 'POST', body: form })
  },
  setStatus: (scoreId: string, status: ScoreStatus) =>
    request<{ score: { _id: string; status: ScoreStatus } }>(`/scores/${scoreId}/status`, { method: "PATCH", body: JSON.stringify({ status }) }),
  getFairness: (jobId: string) => request<FairnessScore>(`/jobs/${jobId}/fairness-score`),
  getAnalytics: (jobId: string) => request<Analytics>(`/jobs/${jobId}/analytics`),
  setWeights: (jobId: string, weights: Weights) => request<{ scoringWeights: Weights }>(`/jobs/${jobId}/weights`, { method: 'PATCH', body: JSON.stringify(weights) }),
  getAdminStats: () => request<AdminStats>('/admin/stats'),
  getAuditLogs: (query: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams()
    Object.entries(query).forEach(([k, v]) => v !== undefined && v !== '' && params.set(k, String(v)))
    return request<AuditPage>(`/admin/audit-logs?${params}`)
  },
  listUsers: () => request<{ users: AdminUser[] }>('/admin/users'),
  updateUser: (id: string, changes: { role?: UserRole; isActive?: boolean }) =>
    request<{ user: AdminUser }>(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(changes) }),
  getRanking: (jobId: string, query: RankingQuery = {}) => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) continue
      params.set(key, Array.isArray(value) ? value.join(',') : String(value))
    }
    const qs = params.toString()
    return request<Ranking>(`/jobs/${jobId}/ranking${qs ? `?${qs}` : ''}`)
  },
  explain: (scoreId: string, refresh = false) =>
    request<{ explanation: AiExplanation; cached: boolean }>(`/scores/${scoreId}/explanation`, { method: 'POST', body: JSON.stringify({ refresh }) }),
  questions: (scoreId: string, refresh = false) =>
    request<{ questions: AiQuestions; cached: boolean }>(`/scores/${scoreId}/questions`, { method: 'POST', body: JSON.stringify({ refresh }) }),
  aiStatus: () => request<AiStatus>('/ai/status'),
}

// Resume files need the login token, so they are fetched as a blob and opened from a local URL.
export async function fetchResumeBlobUrl(resumeId: string): Promise<string> {
  const token = tokenStore.get()
  const res = await fetch(`/api/resumes/${resumeId}/file`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new ApiError(body.error || `Could not open the resume (${res.status})`, res.status)
  }
  return URL.createObjectURL(await res.blob())
}
