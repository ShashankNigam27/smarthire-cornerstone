import Loader from '../components/Loader'
import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import ConfirmDialog from '../components/ConfirmDialog'
import { EmptyState, ToastRegion } from '../components/ui'
import type { Notice } from '../lib/useRanking'
import type { AdminUser, UserRole } from '../types'

const joined = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

export default function AdminUsers() {
  const { user: me } = useAuth()
  const [users, setUsers] = useState<AdminUser[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [deactivating, setDeactivating] = useState<AdminUser | null>(null)
  const [promoting, setPromoting] = useState<AdminUser | null>(null)

  useEffect(() => {
    api
      .listUsers()
      .then((r) => setUsers(r.users))
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(t)
  }, [notice])

  const apply = async (target: AdminUser, changes: { role?: UserRole; isActive?: boolean }, message: string) => {
    setBusyId(target.id)
    try {
      const { user } = await api.updateUser(target.id, changes)
      setUsers((prev) => prev && prev.map((u) => (u.id === user.id ? user : u)))
      setNotice({ text: message, tone: 'ok' })
    } catch (e) {
      setNotice({ text: e instanceof Error ? e.message : 'Could not update the user', tone: 'bad' })
    } finally {
      setBusyId(null)
    }
  }

  const onRoleChange = (u: AdminUser, role: UserRole) => {
    if (role === u.role) return
    if (role === 'admin') setPromoting(u)
    else apply(u, { role }, `${u.name} is now a recruiter.`)
  }

  const admins = users?.filter((u) => u.role === 'admin' && u.isActive).length ?? 0

  return (
    <div className="container-page py-12">
      <h1 className="font-heading text-xl font-medium">Users</h1>
      <p className="mt-2 text-sm text-muted">
        {users ? `${users.length} account${users.length === 1 ? '' : 's'} · ${admins} active admin${admins === 1 ? '' : 's'}` : 'Manage who can use SmartHire.'}
      </p>

      {error && (
        <p role="alert" className="mt-8 rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
          {error}
        </p>
      )}
      {users === null && !error && <Loader label="Loading users" />}

      {users && users.length === 0 && (
        <div className="mt-8">
          <EmptyState icon={Users} title="No users yet">
            Accounts appear here as people sign up.
          </EmptyState>
        </div>
      )}

      {users && users.length > 0 && (
        <div className="card mt-8 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-faint">
                <th scope="col" className="px-6 py-3 font-medium">Name</th>
                <th scope="col" className="px-6 py-3 font-medium">Role</th>
                <th scope="col" className="px-6 py-3 font-medium">Status</th>
                <th scope="col" className="px-6 py-3 font-medium">Joined</th>
                <th scope="col" className="px-6 py-3 font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isMe = u.id === me?.id
                return (
                  <tr key={u.id} className="border-b border-line last:border-0">
                    <td className="px-6 py-4">
                      <p className="font-medium">
                        {u.name}
                        {isMe && <span className="ml-2 text-xs font-normal text-faint">(you)</span>}
                      </p>
                      <p className="text-xs text-faint">{u.email}</p>
                    </td>
                    <td className="px-6 py-4">
                      <label className="sr-only" htmlFor={`role-${u.id}`}>
                        Role for {u.name}
                      </label>
                      <select
                        id={`role-${u.id}`}
                        className="input w-36"
                        value={u.role}
                        disabled={isMe || busyId === u.id}
                        title={isMe ? 'You cannot change your own role' : undefined}
                        onChange={(e) => onRoleChange(u, e.target.value as UserRole)}
                      >
                        <option value="recruiter">Recruiter</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-6 py-4">
                      <span className={u.isActive ? 'chip chip-ok' : 'chip chip-bad'}>{u.isActive ? 'Active' : 'Deactivated'}</span>
                    </td>
                    <td className="px-6 py-4 text-muted">{joined(u.createdAt)}</td>
                    <td className="px-6 py-4 text-right">
                      {u.isActive ? (
                        <button
                          type="button"
                          className="btn btn-secondary px-3"
                          disabled={isMe || busyId === u.id}
                          title={isMe ? 'You cannot deactivate your own account' : undefined}
                          onClick={() => setDeactivating(u)}
                        >
                          Deactivate
                        </button>
                      ) : (
                        <button type="button" className="btn btn-secondary px-3" disabled={busyId === u.id} onClick={() => apply(u, { isActive: true }, `${u.name} was reactivated.`)}>
                          Reactivate
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {deactivating && (
        <ConfirmDialog
          title={`Deactivate ${deactivating.name}?`}
          confirmLabel="Deactivate"
          busyLabel="Deactivating…"
          busy={busyId === deactivating.id}
          onCancel={() => setDeactivating(null)}
          onConfirm={async () => {
            const target = deactivating
            await apply(target, { isActive: false }, `${target.name} was deactivated.`)
            setDeactivating(null)
          }}
        >
          They are signed out immediately and cannot log in. Their jobs and resumes are kept, and you can reactivate them at any time.
        </ConfirmDialog>
      )}

      {promoting && (
        <ConfirmDialog
          title={`Make ${promoting.name} an admin?`}
          confirmLabel="Make admin"
          busyLabel="Saving…"
          busy={busyId === promoting.id}
          onCancel={() => setPromoting(null)}
          onConfirm={async () => {
            const target = promoting
            await apply(target, { role: 'admin' }, `${target.name} is now an admin.`)
            setPromoting(null)
          }}
        >
          Admins can manage every user account, including yours (change roles, deactivate). Admin accounts cannot create or view jobs.
        </ConfirmDialog>
      )}

      <ToastRegion notice={notice} />
    </div>
  )
}
