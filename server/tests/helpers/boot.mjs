// Child process used by the integration tests: the real API on an in-memory MongoDB.
// MONGODB_URI is set here before anything is imported, so the API can never reach the real database in server/.env.
import { MongoMemoryServer } from 'mongodb-memory-server'

const mem = await MongoMemoryServer.create()
process.env.MONGODB_URI = mem.getUri()
await import('../../src/createAdmin.js')
await import('../../src/index.js')

const stop = async () => {
  await mem.stop()
  process.exit(0)
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
