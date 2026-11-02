import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Layout, RequireAuth } from './components/Layout'
import Landing from './pages/Landing'
import Auth from './pages/Auth'

// Every other page loads on first visit, so the first screen does not download charts, PDF tools and the explainer visuals.
const Jobs = lazy(() => import('./pages/Jobs'))
const CreateJob = lazy(() => import('./pages/CreateJob'))
const JobUpload = lazy(() => import('./pages/JobUpload'))
const RankingPage = lazy(() => import('./pages/Ranking'))
const CandidateDetail = lazy(() => import('./pages/CandidateDetail'))
const AnalyticsPage = lazy(() => import('./pages/Analytics'))
const EditJob = lazy(() => import('./pages/EditJob'))
const ComparePage = lazy(() => import('./pages/Compare'))
const AdminUsers = lazy(() => import('./pages/AdminUsers'))
const AdminOverview = lazy(() => import('./pages/AdminOverview'))
const AdminAudit = lazy(() => import('./pages/AdminAudit'))
const HowItWorks = lazy(() => import('./pages/HowItWorks'))
const Developer = lazy(() => import('./pages/Developer'))

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/signup" element={<Auth mode="signup" />} />
        <Route element={<RequireAuth role="admin" />}>
          <Route path="/admin" element={<AdminOverview />} />
          <Route path="/admin/users" element={<AdminUsers />} />
          <Route path="/admin/audit" element={<AdminAudit />} />
        </Route>
        <Route element={<RequireAuth role="recruiter" />}>
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/jobs/new" element={<CreateJob />} />
          <Route path="/jobs/:id/upload" element={<JobUpload />} />
          <Route path="/jobs/:id/ranking" element={<RankingPage />} />
          <Route path="/jobs/:id/edit" element={<EditJob />} />
          <Route path="/jobs/:id/compare" element={<ComparePage />} />
          <Route path="/jobs/:id/analytics" element={<AnalyticsPage />} />
          <Route path="/jobs/:id/candidates/:resumeId" element={<CandidateDetail />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/developer" element={<Developer />} />
        </Route>
      </Route>
    </Routes>
  )
}
