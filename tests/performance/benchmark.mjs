// Performance benchmark against the PRD success metrics:
//   - end-to-end processing time per resume   < 5 seconds
//   - a batch of 100 resumes processed        < 3 minutes
// Runs the real system (API + ML service with the SBERT meaning match ON + an in-memory MongoDB) in a throwaway copy, so it
// never touches your real database. Usage, from the project root:   node tests/performance/benchmark.mjs
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { formWith, newRecruiter, pythonPath, readJd, startStack } from '../../server/tests/helpers/stack.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const BATCH = Number(process.env.BATCH ?? 100)
const SINGLES = Number(process.env.SINGLES ?? 15)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const now = () => performance.now()

const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const at = (p) => s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]
  return { n: s.length, mean: s.reduce((a, b) => a + b, 0) / s.length, p50: at(50), p95: at(95), max: s.at(-1), min: s[0] }
}
const fmt = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`)
const row = (label, st) => `| ${label} | ${st.n} | ${fmt(st.mean)} | ${fmt(st.p50)} | ${fmt(st.p95)} | ${fmt(st.max)} |`
const log = (...a) => console.log(...a)

const python = pythonPath()
if (!python) {
  console.error('The ml-service virtual environment is missing; the benchmark needs the real ML service.')
  process.exit(2)
}

// ---------------------------------------------------------------- the batch
const batchDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smarthire-bench-'))
const made = spawnSync(python, [path.join(here, 'make_batch.py'), batchDir, String(BATCH)], { encoding: 'utf8' })
if (made.status !== 0) {
  console.error(made.stderr || made.stdout)
  process.exit(2)
}
const files = fs.readdirSync(batchDir).sort()
const bytes = files.reduce((a, f) => a + fs.statSync(path.join(batchDir, f)).size, 0)
log(`batch: ${files.length} distinct resumes, ${(bytes / 1024 / 1024).toFixed(1)} MB (${files.filter((f) => f.endsWith('.docx')).length} Word)`)

// ---------------------------------------------------------------- the system
log('starting the system with the semantic model on ...')
const stack = await startStack({ semantic: true })
const results = { startedAt: new Date().toISOString() }
try {
  const t0 = now()
  for (;;) {
    const h = await (await fetch(`${stack.mlBase}/health`)).json()
    if (h.semantic === 'ready') break
    if (h.semantic === 'unavailable') throw new Error(`semantic model unavailable: ${h.semantic_error}`)
    if (now() - t0 > 240_000) throw new Error('semantic model did not load in 4 minutes')
    await sleep(500)
  }
  results.modelLoadMs = now() - t0
  log(`semantic model ready after ${fmt(results.modelLoadMs)}`)

  const rec = await newRecruiter(stack, 'bench')
  const jd = readJd('Job1', 'Job1_Backend_Engineer_JD.txt')
  const body = { title: 'Backend Engineer', description: jd, requiredSkills: ['REST APIs', 'Java', 'Spring Boot', 'PostgreSQL', 'Redis', 'Kafka', 'Docker', 'AWS'], minExperienceYears: 2, minEducationLevel: 'bachelor' }
  const newJob = async () => (await stack.call('POST', '/jobs', { token: rec.token, body })).data.job

  // ---- 1. the ML service alone, one resume at a time (no queue)
  log('1/5 ML service, one resume at a time ...')
  const mlTimes = []
  for (const f of files) {
    const form = new FormData()
    form.append('file', new Blob([fs.readFileSync(path.join(batchDir, f))]), f)
    form.append('jd_text', jd)
    form.append('required_skills', JSON.stringify(body.requiredSkills))
    form.append('weights', JSON.stringify({ skills: 0.67, text: 0.33 }))
    form.append('blind', 'false')
    const t = now()
    const res = await fetch(`${stack.mlBase}/analyze`, { method: 'POST', body: form })
    await res.arrayBuffer()
    if (!res.ok) throw new Error(`ML service returned ${res.status} for ${f}`)
    mlTimes.push(now() - t)
  }
  results.mlAlone = stats(mlTimes)

  // ---- 2. one resume, upload to scored, on an idle system
  log('2/5 single upload to scored, one at a time ...')
  const singles = []
  const singleJob = await newJob()
  for (const f of files.slice(0, SINGLES)) {
    const t = now()
    const up = await stack.call('POST', `/jobs/${singleJob._id}/resumes`, { token: rec.token, form: formWith([f], batchDir) })
    const id = up.data.resumes[0].id
    for (;;) {
      const st = (await stack.call('GET', `/jobs/${singleJob._id}/resumes?ids=${id}`, { token: rec.token })).data.resumes[0].parseStatus
      if (st === 'parsed' || st === 'failed') {
        if (st === 'failed') throw new Error(`${f} failed`)
        break
      }
      await sleep(40)
    }
    singles.push(now() - t)
  }
  results.singleEndToEnd = stats(singles)

  // ---- 3. the whole batch in one upload
  log(`3/5 batch of ${files.length} in one upload ...`)
  const batchJob = await newJob()
  const t1 = now()
  const up = await stack.call('POST', `/jobs/${batchJob._id}/resumes`, { token: rec.token, form: formWith(files, batchDir) })
  results.uploadRequestMs = now() - t1
  if (up.status !== 202) throw new Error(`batch upload returned ${up.status}`)
  const done = new Map()
  let status = []
  while (done.size < files.length) {
    status = (await stack.call('GET', `/jobs/${batchJob._id}/resumes`, { token: rec.token })).data.resumes
    for (const r of status) if ((r.parseStatus === 'parsed' || r.parseStatus === 'failed') && !done.has(r.id)) done.set(r.id, { at: now() - t1, status: r.parseStatus })
    if (now() - t1 > 600_000) throw new Error('batch did not finish in 10 minutes')
    await sleep(200)
  }
  results.batchTotalMs = now() - t1
  results.batchFailed = [...done.values()].filter((d) => d.status === 'failed').length
  results.batchPerResumeMs = results.batchTotalMs / files.length
  results.batchThroughputPerMin = (files.length / results.batchTotalMs) * 60_000

  // ---- 4. reading the results back
  log('4/5 reading the ranking and re-weighting ...')
  const rankTimes = []
  let payload = 0
  for (let i = 0; i < 30; i += 1) {
    const t = now()
    const res = await fetch(`${stack.base}/jobs/${batchJob._id}/ranking`, { headers: { Authorization: `Bearer ${rec.token}` } })
    const text = await res.text()
    rankTimes.push(now() - t)
    payload = text.length
  }
  results.rankingRead = { ...stats(rankTimes), payloadKb: payload / 1024 }
  const jobsTimes = []
  for (let i = 0; i < 30; i += 1) {
    const t = now()
    await stack.call('GET', '/jobs', { token: rec.token })
    jobsTimes.push(now() - t)
  }
  results.jobsList = stats(jobsTimes)
  const weightTimes = []
  for (let i = 0; i < 10; i += 1) {
    const t = now()
    await stack.call('PATCH', `/jobs/${batchJob._id}/weights`, { token: rec.token, body: i % 2 ? { skills: 0.4, experience: 0.25, education: 0.15, text: 0.2 } : { skills: 0.7, experience: 0.1, education: 0.1, text: 0.1 } })
    weightTimes.push(now() - t)
  }
  results.weightsRecompute = stats(weightTimes)

  // ---- 5. many people at once
  log('5/5 20 people opening the ranking at the same time ...')
  const concurrent = []
  for (let round = 0; round < 5; round += 1) {
    const t = now()
    const times = await Promise.all(
      Array.from({ length: 20 }, async () => {
        const s = now()
        const res = await fetch(`${stack.base}/jobs/${batchJob._id}/ranking`, { headers: { Authorization: `Bearer ${rec.token}` } })
        await res.arrayBuffer()
        if (!res.ok) throw new Error(`ranking returned ${res.status} under load`)
        return now() - s
      }),
    )
    concurrent.push(...times)
    void t
  }
  results.concurrentRanking = stats(concurrent)
} finally {
  await stack.stop()
  fs.rmSync(batchDir, { recursive: true, force: true })
}

// ---------------------------------------------------------------- report
const cpu = os.cpus()
const py = spawnSync(python, ['--version'], { encoding: 'utf8' })
results.environment = {
  os: `${os.type()} ${os.release()}`,
  cpu: `${cpu[0].model.trim()} (${cpu.length} threads)`,
  ramGb: Math.round(os.totalmem() / 1024 ** 3),
  node: process.version,
  python: (py.stdout || py.stderr).trim(),
}
const targetSingle = 5_000
const targetBatch = 180_000
const verdict = (ok) => (ok ? 'PASS' : 'FAIL')
results.verdicts = {
  singleP95: results.singleEndToEnd.p95 < targetSingle,
  singleMean: results.singleEndToEnd.mean < targetSingle,
  batch: results.batchTotalMs < targetBatch && results.batchFailed === 0,
}

fs.mkdirSync(path.join(here, 'results'), { recursive: true })
fs.writeFileSync(path.join(here, 'results', 'benchmark-latest.json'), JSON.stringify(results, null, 2))

const md = `# Performance results

Measured ${results.startedAt.slice(0, 10)} with \`node tests/performance/benchmark.mjs\`. The numbers come from the real system (API, ML service with the semantic SBERT match on, scoring queue as shipped) running locally against an in-memory MongoDB.

## PRD targets

| Metric | Target | Measured | Result |
|---|---|---|---|
| End-to-end time per resume (upload to scored, idle system), mean | < 5 s | ${fmt(results.singleEndToEnd.mean)} | ${verdict(results.verdicts.singleMean)} |
| End-to-end time per resume, 95th percentile | < 5 s | ${fmt(results.singleEndToEnd.p95)} | ${verdict(results.verdicts.singleP95)} |
| Batch of ${files.length} resumes processed | < 3 min | ${fmt(results.batchTotalMs)} (${results.batchFailed} failed) | ${verdict(results.verdicts.batch)} |

## Detail

| Measurement | Runs | Mean | Median | 95th pct | Slowest |
|---|---|---|---|---|---|
${row('ML service alone, one resume at a time', results.mlAlone)}
${row('Upload to scored, one resume at a time', results.singleEndToEnd)}
${row('Read the ranking (' + files.length + ' candidates, ' + results.rankingRead.payloadKb.toFixed(0) + ' KB)', results.rankingRead)}
${row('Read the jobs list', results.jobsList)}
${row('Change weights and recompute ' + files.length + ' totals', results.weightsRecompute)}
${row('Open the ranking, 20 people at once', results.concurrentRanking)}

- **Batch:** ${files.length} distinct résumés (mixed PDF and Word, ${(bytes / 1024 / 1024).toFixed(1)} MB) in one upload. The upload request returned in ${fmt(results.uploadRequestMs)}; scoring finished ${fmt(results.batchTotalMs)} after it started, which is ${fmt(results.batchPerResumeMs)} per résumé or ${results.batchThroughputPerMin.toFixed(0)} résumés a minute.
- **First-use cost:** the semantic model took ${fmt(results.modelLoadMs)} to load after the ML service started. The API waits for it, so the first batch after a restart is slower by that much.
- **Scoring concurrency:** the API scores two résumés at a time (\`CONCURRENCY\` in \`server/src/pipeline.js\`).

## Environment

${Object.entries(results.environment).map(([k, v]) => `- **${k}:** ${v}`).join('\n')}

## Read this before quoting the numbers

- The database was a local in-memory MongoDB. Against MongoDB Atlas every database call adds a network round trip (about 25 to 60 ms measured from this machine), and a page makes several calls, so pages that read data will be 100 to 300 ms slower than the table above. Scoring time is dominated by the ML service, so the per-résumé and batch figures change little.
- The machine was also running other applications (browser, editor), so treat the figures as typical for a laptop, not as a clean-room measurement.
- The synthetic résumés are about one page each; very long or scanned (OCR) résumés take longer. Scanned PDFs are read with OCR and were not part of this batch.
- Run it again with \`BATCH=100 SINGLES=15 node tests/performance/benchmark.mjs\`; the generator is seeded, so the same résumés are produced each time.
`
fs.writeFileSync(path.join(here, 'RESULTS.md'), md)
log('\n' + md)
process.exit(Object.values(results.verdicts).every(Boolean) ? 0 : 1)
