// Measures the real language model (Ollama + Qwen 2.5 3B) on the 25 Job4 candidates: how long an explanation and a set of interview
// questions take, how often the model's answer passes the fact check, and what the answers actually say.
// Needs Ollama running with the model installed. Run from the project root:   node tests/evaluation/llm_check.mjs
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { formWith, newRecruiter, readJd, startStack, uploadsDir, waitForScored } from '../../server/tests/helpers/stack.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:3b'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b)
  const at = (p) => s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]
  return { n: s.length, mean: s.reduce((a, b) => a + b, 0) / s.length, median: at(50), p95: at(95), max: s.at(-1), min: s[0] }
}
const sec = (ms) => `${(ms / 1000).toFixed(1)} s`

const stack = await startStack({ semantic: true, env: { LLM_PROVIDER: 'ollama', OLLAMA_MODEL: MODEL, AI_RATE_LIMIT: '1000', LLM_TIMEOUT_MS: '90000' } })
let report
try {
  for (;;) {
    const h = await (await fetch(`${stack.mlBase}/health`)).json()
    if (h.semantic !== 'loading') break
    await sleep(500)
  }
  const rec = await newRecruiter(stack, 'llm')
  const status = (await stack.call('GET', '/ai/status', { token: rec.token })).data
  if (!status.ready) throw new Error(`The model is not ready: ${status.reason}`)
  console.log(`model ready: ${status.model}`)

  const jd = readJd('Job4', 'Job4_Data_Analyst_JD.txt')
  const ex = (await stack.call('POST', '/jobs/extract-requirements', { token: rec.token, body: { description: jd } })).data
  const job = (await stack.call('POST', '/jobs', { token: rec.token, body: { title: 'Data Analyst', description: jd, requiredSkills: ex.skills, minExperienceYears: ex.minExperienceYears, minEducationLevel: ex.minEducationLevel } })).data.job
  const files = fs.readdirSync(uploadsDir('Job4')).filter((f) => /_Resume\.(pdf|docx)$/.test(f))
  await stack.call('POST', `/jobs/${job._id}/resumes`, { token: rec.token, form: formWith(files, uploadsDir('Job4')) })
  const ranking = await waitForScored(stack, rec.token, job._id, files.length)

  const timed = async (kind, scoreId) => {
    const t = performance.now()
    const res = await stack.call('POST', `/scores/${scoreId}/${kind}`, { token: rec.token, body: {} })
    return { ms: performance.now() - t, data: res.data[kind === 'explanation' ? 'explanation' : 'questions'], status: res.status }
  }

  const rows = []
  for (const c of ranking.candidates) {
    const e = await timed('explanation', c.scoreId)
    const q = await timed('questions', c.scoreId)
    rows.push({ rank: c.rank, file: c.fileName.replace('_Resume', ''), score: c.overallScore, e, q })
    process.stdout.write(`${String(c.rank).padStart(2)} ${c.fileName.padEnd(36)} explanation ${sec(e.ms)} (${e.data.source}) · questions ${sec(q.ms)} (${q.data.source})\n`)
  }

  let gpu = 'not checked'
  try {
    const exe = path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Ollama', 'ollama.exe')
    gpu = execFileSync(fs.existsSync(exe) ? exe : 'ollama', ['ps'], { encoding: 'utf8' }).trim()
  } catch {
    /* ollama ps is only for the report */
  }

  const ok = (r) => r.data.source === 'model'
  const first = (r) => r.data.source === 'model' && r.data.attempts === 1
  const reasons = (kind) => {
    const m = new Map()
    for (const r of rows) if (!ok(r[kind])) m.set(r[kind].data.reason, (m.get(r[kind].data.reason) ?? 0) + 1)
    return [...m.entries()]
  }
  report = { rows, gpu, status, explanation: stats(rows.map((r) => r.e.ms)), questions: stats(rows.map((r) => r.q.ms)), warmExplanation: stats(rows.slice(1).map((r) => r.e.ms)), reasonsE: reasons('e'), reasonsQ: reasons('q'), okE: rows.filter((r) => ok(r.e)).length, okQ: rows.filter((r) => ok(r.q)).length, firstE: rows.filter((r) => first(r.e)).length, firstQ: rows.filter((r) => first(r.q)).length }
} finally {
  await stack.stop()
}

const n = report.rows.length
const pct = (k) => `${Math.round((100 * k) / n)}%`
const sample = (label, r) => `### ${label} (rank ${r.rank}, score ${r.score})\n\n**Explanation** (${r.e.data.source}, ${sec(r.e.ms)}): **${r.e.data.fit}.** ${r.e.data.summary.replace(new RegExp(`^${r.e.data.fit}[:.,]?\\s*`, 'i'), '')}\n\n${r.e.data.strengths.map((s) => `- + ${s}`).join('\n')}\n${r.e.data.concerns.map((s) => `- − ${s}`).join('\n')}\n\n**Questions** (${r.q.data.source}, ${sec(r.q.ms)}):\n\n${r.q.data.items.map((q, i) => `${i + 1}. *${q.category}:* ${q.text}`).join('\n')}\n`
const byFile = (f) => report.rows.find((r) => r.file.startsWith(f))
const md = `# Language model check: ${MODEL} on the 25 Job4 candidates

Measured ${new Date().toISOString().slice(0, 10)} by \`tests/evaluation/llm_check.mjs\`, through the real API, with the real scoring service and Ollama on this computer.

| Measurement | Explanation | Interview questions |
|---|---|---|
| Time per answer, mean (n = ${n}) | ${sec(report.explanation.mean)} | ${sec(report.questions.mean)} |
| Median | ${sec(report.explanation.median)} | ${sec(report.questions.median)} |
| 95th percentile | ${sec(report.explanation.p95)} | ${sec(report.questions.p95)} |
| Slowest (the first call includes loading the model) | ${sec(report.explanation.max)} | ${sec(report.questions.max)} |
| Answers that passed the fact check (used as written) | ${report.okE} of ${n} (${pct(report.okE)}) | ${report.okQ} of ${n} (${pct(report.okQ)}) |
| ...of which on the first try | ${report.firstE} of ${n} | ${report.firstQ} of ${n} |
| Fell back to the standard text | ${n - report.okE} | ${n - report.okQ} |

${report.reasonsE.length + report.reasonsQ.length ? `**Why answers fell back:**\n\n${[...report.reasonsE.map(([r, k]) => `- Explanation, ${k}×: ${r}`), ...report.reasonsQ.map(([r, k]) => `- Questions, ${k}×: ${r}`)].join('\n')}\n` : 'No answer fell back to the standard text.\n'}
**Where the model ran** (\`ollama ps\` right after the run):

\`\`\`
${report.gpu}
\`\`\`

Machine: ${os.cpus()[0].model.trim()}, ${Math.round(os.totalmem() / 1024 ** 3)} GB RAM, NVIDIA GTX 1650 Max-Q (4 GB). The model answers with the temperature at 0.2 and a fixed seed, so the wording is steady between runs.

## What it wrote

${[['Best fit', byFile('Ananya')], ['Copies the job description', byFile('Arpit')], ['Weak fit', byFile('Neha')]].filter(([, r]) => r).map(([l, r]) => sample(l, r)).join('\n')}
### Every explanation summary

| Rank | Score | Fit | Written by | Summary |
|---|---|---|---|---|
${report.rows.map((r) => `| ${r.rank} | ${r.score} | ${r.e.data.fit} | ${r.e.data.source === 'model' ? 'model' : 'fallback'} | ${r.e.data.summary} |`).join('\n')}

## How to read this

- Time is measured at the API, from the click to the answer, so it includes the fact check and the database write.
- "Passed the fact check" means the answer mentioned no number or skill outside the candidate's facts, no personal attribute, and the fit label the rules chose. It does not mean the wording is good: read the samples above.
- Only 25 synthetic candidates from one job were measured, on one laptop. The figures describe this setup, not every machine.
`
fs.writeFileSync(path.join(here, 'LLM_RESULTS.md'), md)
console.log('\n' + md)
