import './env.js'
import express from 'express'
import cors from 'cors'
import mongoose from 'mongoose'
import multer from 'multer'
import routes from './routes.js'
import adminRoutes from './adminRoutes.js'
import aiRoutes from './aiRoutes.js'
import { requeueUnfinished } from './pipeline.js'
import { Job } from './models.js'
import { backfillScoreParts } from './scoring.js'

const PORT = process.env.PORT || 4000

async function connectDb() {
  if (process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI)
    console.log('[db] connected to MongoDB (MONGODB_URI)')
    return
  }
  const { MongoMemoryServer } = await import('mongodb-memory-server')
  const mem = await MongoMemoryServer.create()
  await mongoose.connect(mem.getUri())
  console.warn('[db] MONGODB_URI not set — using an in-memory MongoDB. Data is lost when the server stops.')
}

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))
app.get('/health', (_req, res) => res.json({ ok: true }))
app.use('/admin', adminRoutes)
app.use(aiRoutes)
app.use(routes)

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'One of the files is larger than 10 MB.' : err.code === 'LIMIT_FILE_COUNT' ? 'You can upload up to 200 resumes at once.' : err.message
    return res.status(400).json({ error: msg })
  }
  if (err.code === 'BAD_FILE_TYPE') return res.status(400).json({ error: err.message })
  console.error(err)
  res.status(500).json({ error: 'Something went wrong on the server.' })
})

await connectDb()
// Scores saved before experience and education existed get those parts filled in. No ML call and no change to any total
// whose job gives them zero weight.
const backfilled = await backfillScoreParts(Job)
if (backfilled) console.log(`[scores] added experience and education parts to ${backfilled} existing scores`)
await requeueUnfinished()
app.listen(PORT, () => console.log(`[api] listening on http://localhost:${PORT}`))
