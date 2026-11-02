import { PageLoader } from './Loader'
import { Suspense, useEffect } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { homePath, useAuth } from '../lib/auth'
import type { UserRole } from '../types'

export function Layout() {
  const { user, signOut } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const wide = /^\/jobs\/[^/]+\/(ranking|compare)$/.test(pathname) || pathname === '/admin/audit'
  const frame = wide ? 'container-wide' : pathname === '/jobs' ? 'container-narrow' : 'container-page'

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-navy">
        {/* On a phone the logo and the links sit on two rows; from the sm breakpoint up it is one 64px bar. */}
        <div className={`${frame} flex flex-wrap items-center justify-between gap-x-4 py-2 sm:h-16 sm:flex-nowrap sm:py-0`}>
          <Link to={user ? homePath(user.role) : '/'} className="rounded-ui bg-gold px-3 py-1 font-heading text-lg font-semibold text-navy t-ui hover:bg-[#a67a0a]">
            SmartHire
          </Link>

          <nav className="flex w-full items-center justify-between gap-1 text-sm sm:w-auto sm:justify-start sm:gap-2">
            {user ? (
              <>
                {(user.role === 'admin'
                  ? [
                      { to: '/admin', label: 'Overview', end: true },
                      { to: '/admin/users', label: 'Users', end: false },
                      { to: '/admin/audit', label: 'Audit log', end: false },
                    ]
                  : [
                      { to: '/jobs', label: 'Jobs', end: false },
                      { to: '/how-it-works', label: 'How it works', end: false },
                      { to: '/developer', label: 'Developer', end: false },
                    ]
                ).map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => `whitespace-nowrap px-2 py-2 font-medium t-ui sm:px-3 ${isActive ? 'text-gold' : 'text-white/80 hover:text-white'}`}
                  >
                    {item.label}
                  </NavLink>
                ))}
                <span className="hidden px-3 text-white/60 sm:inline">
                  {user.name}
                  {user.role === 'admin' && <span className="ml-2 rounded-ui border border-white/30 px-2 py-0.5 text-xs text-white/80">Admin</span>}
                </span>
                <button
                  type="button"
                  className="cursor-pointer whitespace-nowrap px-2 py-2 font-medium text-white/80 t-ui hover:text-white sm:px-3"
                  onClick={() => {
                    signOut()
                    navigate('/')
                  }}
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="px-3 py-2 font-medium text-white/80 t-ui hover:text-white">
                  Log in
                </Link>
                <Link to="/signup" className="px-3 py-2 font-medium text-gold t-ui hover:text-white">
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Keyed by the path so each page mounts fresh and plays the soft entrance. */}
      <main key={pathname} className="page-enter flex-1">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="border-t border-line py-6">
        <p className={`${frame} text-xs text-faint`}>SmartHire — resume screening with explainable ranking.</p>
      </footer>
    </div>
  )
}

// Logged-in only, and only for the given role. Hiding links is not security (the API enforces roles),
// this just gives each user a sensible page instead of a screen of errors.
export function RequireAuth({ role }: { role?: UserRole }) {
  const { user, loading } = useAuth()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) {
    if (user.role === 'admin') return <Navigate to={homePath('admin')} replace />
    return (
      <div className="container-page py-16">
        <h1 className="font-heading text-xl font-medium">You do not have access to this page</h1>
        <p className="mt-2 max-w-md text-sm text-muted">This area is for administrators only.</p>
        <Link to={homePath(user.role)} className="btn btn-primary mt-6">
          Back to your jobs
        </Link>
      </div>
    )
  }
  return <Outlet />
}
