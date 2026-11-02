// One-off: create an admin, or promote an existing account to admin.
//   ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD=... npm run create-admin
// Credentials are read from the environment on purpose: nothing is hard-coded, and no default admin exists.
import './env.js'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { User } from './models.js'

const { ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD, MONGODB_URI } = process.env

if (!MONGODB_URI) {
  console.error('MONGODB_URI is not set. This script needs the real database (the in-memory one is wiped on restart).')
  process.exit(1)
}
if (!ADMIN_EMAIL) {
  console.error('Set ADMIN_EMAIL (and ADMIN_NAME and ADMIN_PASSWORD when creating a new account).')
  process.exit(1)
}

await mongoose.connect(MONGODB_URI)
const email = ADMIN_EMAIL.toLowerCase().trim()
const existing = await User.findOne({ email })

if (existing) {
  existing.role = 'admin'
  existing.isActive = true
  await existing.save()
  console.log(`Existing account ${email} is now an admin.`)
} else {
  if (!ADMIN_NAME || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 6) {
    console.error('Creating a new admin needs ADMIN_NAME and an ADMIN_PASSWORD of at least 6 characters.')
    await mongoose.disconnect()
    process.exit(1)
  }
  await User.create({ name: ADMIN_NAME.trim(), email, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 10), role: 'admin' })
  console.log(`Admin account ${email} created.`)
}

await mongoose.disconnect()
