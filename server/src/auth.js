import jwt from 'jsonwebtoken'
import { User } from './models.js'

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me'

export const signToken = (user) => jwt.sign({ sub: user.id }, SECRET, { expiresIn: '7d' })

export const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role })

// The user is re-read from the database on every request, so a role change or a deactivation
// takes effect immediately instead of waiting for the 7-day token to expire.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return res.status(401).json({ error: 'Please log in to continue.' })
  try {
    const payload = jwt.verify(token, SECRET)
    const user = await User.findById(payload.sub)
    if (!user) return res.status(401).json({ error: 'Account no longer exists.' })
    if (user.isActive === false) return res.status(401).json({ error: 'This account has been deactivated.' })
    req.user = user
    next()
  } catch {
    res.status(401).json({ error: 'Your session has expired. Please log in again.' })
  }
}

// Must run after requireAuth. Wrong role is 403 (we know who you are, you may not do this).
export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'You do not have permission to do this.' })
  next()
}

export const requireRecruiter = requireRole('recruiter')
