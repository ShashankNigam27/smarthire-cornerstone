import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { homePath, useAuth } from '../lib/auth'

// The same rule the server applies on signup: something@something.tld, no spaces.
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const isSignup = mode === 'signup'
  const { user, signIn } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (user) return <Navigate to={homePath(user.role)} replace />

  const emailBad = error.startsWith('Enter a valid email')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    // Checked here (the form has native validation off so the messages match the rest of the app).
    const problem = isSignup && !name.trim()
      ? 'Enter your full name.'
      : !EMAIL_FORMAT.test(email.trim())
        ? 'Enter a valid email address, like name@example.com.'
        : !password
          ? 'Enter your password.'
          : isSignup && password.length < 6
            ? 'Password must be at least 6 characters.'
            : ''
    if (problem) {
      setError(problem)
      if (problem.startsWith('Enter a valid email')) document.getElementById('email')?.focus()
      return
    }
    setError('')
    setBusy(true)
    try {
      const res = isSignup ? await api.signup({ name, email, password }) : await api.login({ email, password })
      signIn(res.token, res.user)
      navigate(homePath(res.user.role))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="container-page py-16">
      <div className="mx-auto max-w-md">
        <h1 className="font-heading text-xl font-medium">{isSignup ? 'Create your recruiter account' : 'Log in to SmartHire'}</h1>
        <p className="mt-2 text-sm text-muted">
          {isSignup ? 'You will be able to post jobs and rank resumes right away.' : 'Pick up where you left off.'}
        </p>

        <form onSubmit={submit} className="card mt-8 space-y-6 p-6" noValidate>
          {isSignup && (
            <div>
              <label htmlFor="name" className="field-label">
                Full name
              </label>
              <input id="name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
            </div>
          )}
          <div>
            <label htmlFor="email" className="field-label">
              Email
            </label>
            <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" aria-invalid={emailBad} aria-describedby={emailBad ? 'auth-error' : undefined} required />
          </div>
          <div>
            <label htmlFor="password" className="field-label">
              Password
            </label>
            <input
              id="password"
              type="password"
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              minLength={6}
              required
            />
            {isSignup && <p className="field-hint">At least 6 characters.</p>}
          </div>

          {error && (
            <p id="auth-error" role="alert" className="rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy ? 'Please wait…' : isSignup ? 'Create account' : 'Log in'}
          </button>
        </form>

        <p className="mt-6 text-sm text-muted">
          {isSignup ? 'Already have an account? ' : 'New to SmartHire? '}
          <Link to={isSignup ? '/login' : '/signup'} className="link">
            {isSignup ? 'Log in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </div>
  )
}
