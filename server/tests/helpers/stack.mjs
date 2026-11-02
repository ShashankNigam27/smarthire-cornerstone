// Starts a throwaway copy of the system for the integration tests:
//   - the API on a free port, with an in-memory MongoDB and its own upload folder
//   - the ML service on a free port, if the Python environment is installed (the semantic model is switched off for speed)
// Nothing here touches server/.env data: boot.mjs forces the in-memory database.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')
export const ADMIN = { email: 'test.admin@example.com', name: 'Test Admin', password: 'test-admin-123' }

const freePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolve(port))
    })
    srv.on('error', reject)
  })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitFor(url, label, ms) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2_000) })
      if (res.ok) return
    } catch {
      /* not up yet */
    }
    await sleep(300)
  }
  throw new Error(`${label} did not start within ${Math.round(ms / 1000)} s`)
}

function kill(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'])
  else child.kill('SIGTERM')
}

export function pythonPath() {
  const candidates = [path.join(root, 'ml-service/.venv/Scripts/python.exe'), path.join(root, 'ml-service/.venv/bin/python')]
  return candidates.find((p) => fs.existsSync(p)) ?? null
}

// `semantic: true` runs the ML service as shipped, with the SBERT meaning match on (the tests switch it off for speed).
export async function startStack({ ml = true, semantic = false, env = {} } = {}) {
  const children = []
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smarthire-test-'))
  const apiPort = await freePort()
  let mlPort = null

  const python = ml ? pythonPath() : null
  if (python) {
    mlPort = await freePort()
    const child = spawn(python, ['-m', 'uvicorn', 'main:app', '--port', String(mlPort)], {
      cwd: path.join(root, 'ml-service'),
      env: { ...process.env, SBERT_ENABLED: semantic ? '1' : '0' },
      stdio: 'ignore',
    })
    children.push(child)
    await waitFor(`http://127.0.0.1:${mlPort}/health`, 'ML service', 90_000)
  }

  const api = spawn(process.execPath, [path.join(here, 'boot.mjs')], {
    cwd: path.join(root, 'server'),
    env: {
      ...process.env,
      PORT: String(apiPort),
      ML_SERVICE_URL: `http://127.0.0.1:${mlPort ?? 1}`,
      UPLOAD_DIR: uploadDir,
      JWT_SECRET: 'test-secret',
      ADMIN_EMAIL: ADMIN.email,
      ADMIN_NAME: ADMIN.name,
      ADMIN_PASSWORD: ADMIN.password,
      // Tests never reach a real language model unless one is asked for.
      LLM_PROVIDER: 'off',
      ...env,
    },
    stdio: 'ignore',
  })
  children.push(api)
  const base = `http://127.0.0.1:${apiPort}`
  await waitFor(`${base}/health`, 'API', 120_000)

  const call = async (method, route, { token, body, form } = {}) => {
    const res = await fetch(base + route, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: form ?? (body ? JSON.stringify(body) : undefined),
    })
    const type = res.headers.get('content-type') ?? ''
    return { status: res.status, headers: res.headers, data: type.includes('json') ? await res.json() : null }
  }

  // Guard: this must be the throwaway stack with its own seeded admin, never anything else.
  const guard = await call('POST', '/auth/login', { body: { email: ADMIN.email, password: ADMIN.password } })
  if (guard.status !== 200 || guard.data.user.role !== 'admin') {
    children.forEach(kill)
    throw new Error('The test API did not come up with its seeded admin; refusing to continue.')
  }

  return {
    base,
    call,
    mlBase: mlPort ? `http://127.0.0.1:${mlPort}` : null,
    hasMl: Boolean(python),
    adminToken: guard.data.token,
    async stop() {
      children.forEach(kill)
      await sleep(300)
      fs.rmSync(uploadDir, { recursive: true, force: true })
    },
  }
}

let counter = 0
export async function newRecruiter(stack, label = 'rec') {
  counter += 1
  const email = `${label}-${Date.now()}-${counter}@example.com`
  const res = await stack.call('POST', '/auth/signup', { body: { name: `Test ${label}`, email, password: 'secret123' } })
  return { email, password: 'secret123', token: res.data.token, user: res.data.user, status: res.status }
}

export function formWith(files, dir) {
  const form = new FormData()
  for (const f of files) {
    const type = f.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf'
    form.append('resumes', new Blob([fs.readFileSync(path.join(dir, f))], { type }), f)
  }
  return form
}

export const uploadsDir = (job) => path.join(root, 'uploads', job)
export const readJd = (job, file) => fs.readFileSync(path.join(root, 'uploads', job, file), 'utf8').trim()

export async function waitForScored(stack, token, jobId, count, ms = 120_000) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    const { data } = await stack.call('GET', `/jobs/${jobId}/ranking`, { token })
    if (data.candidates.length + data.processing.length === count && data.processing.length === 0) return data
    await sleep(500)
  }
  throw new Error(`Not all ${count} resumes were scored in time`)
}
