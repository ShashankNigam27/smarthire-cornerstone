// The AI explanation and interview questions through the real API, with a stand-in for the language model.
// The stand-in records everything it is sent, which lets these tests prove that no name, contact detail or school ever reaches a model.
import test, { after, before, describe } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import { ADMIN, formWith, newRecruiter, readJd, startStack, uploadsDir, waitForScored } from './helpers/stack.mjs'

const FILES = ['Ananya_Deshmukh_Resume.pdf', 'Arpit_Dubey_Resume.pdf', 'Neha_Kulshreshtha_Resume.pdf']
const IDENTITY = /Ananya|Deshmukh|Arpit|Dubey|Neha|Kulshreshtha|@example\.com|\+91|Indian Institute|Madhav|Harcourt/i

// ---------------------------------------------------------------- the stand-in model
let mode = 'good' // good | wrong-number | bad-json | server-error
let chatCalls = 0
const received = []
const stub = http.createServer((req, res) => {
  let body = ''
  req.on('data', (c) => (body += c))
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'qwen2.5:3b' }] }))
    chatCalls += 1
    received.push(body)
    if (mode === 'server-error') {
      res.statusCode = 500
      return res.end('boom')
    }
    const { messages } = JSON.parse(body)
    const input = JSON.parse(messages[1].content)
    let content
    if (mode === 'bad-json') content = 'this is not json'
    else if (input.seeds) content = JSON.stringify({ questions: input.seeds })
    else {
      // The model is asked for a summary only; the points under it are written by rules.
      content = JSON.stringify({ summary: `It scores ${mode === 'wrong-number' ? 99 : input.scoreOutOf100} out of 100.` })
    }
    res.end(JSON.stringify({ message: { role: 'assistant', content }, total_duration: 1 }))
  })
})
await new Promise((r) => stub.listen(0, '127.0.0.1', r))

let stack
let rec
let job
let ranking
const byFile = (name) => ranking.candidates.find((c) => c.fileName === name)

before(async () => {
  stack = await startStack({ env: { AI_RATE_LIMIT: '1000', LLM_PROVIDER: 'ollama', OLLAMA_URL: `http://127.0.0.1:${stub.address().port}`, OLLAMA_MODEL: 'qwen2.5:3b' } })
  if (!stack.hasMl) return
  rec = await newRecruiter(stack, 'ai')
  const jd = readJd('Job4', 'Job4_Data_Analyst_JD.txt')
  const ex = (await stack.call('POST', '/jobs/extract-requirements', { token: rec.token, body: { description: jd } })).data
  job = (await stack.call('POST', '/jobs', { token: rec.token, body: { title: 'Data Analyst', description: jd, requiredSkills: ex.skills, minExperienceYears: ex.minExperienceYears, minEducationLevel: ex.minEducationLevel } })).data.job
  await stack.call('POST', `/jobs/${job._id}/resumes`, { token: rec.token, form: formWith(FILES, uploadsDir('Job4')) })
  ranking = await waitForScored(stack, rec.token, job._id, FILES.length)
})
after(async () => {
  await stack?.stop()
  stub.close()
})

const needsMl = (name, fn) => test(name, async (t) => (stack.hasMl ? fn(t) : t.skip('ML service environment not installed')))
const explain = (token, id, body = {}) => stack.call('POST', `/scores/${id}/explanation`, { token, body })
const ask = (token, id, body = {}) => stack.call('POST', `/scores/${id}/questions`, { token, body })

describe('explanation', () => {
  needsMl('the status endpoint reports a ready model', async () => {
    const { status, data } = await stack.call('GET', '/ai/status', { token: rec.token })
    assert.equal(status, 200)
    assert.deepEqual({ ready: data.ready, model: data.model, provider: data.provider }, { ready: true, model: 'qwen2.5:3b', provider: 'ollama' })
  })

  needsMl('a model answer is returned, labelled, and saved for next time', async () => {
    mode = 'good'
    const c = byFile('Ananya_Deshmukh_Resume.pdf')
    const before = chatCalls
    const first = await explain(rec.token, c.scoreId)
    assert.equal(first.status, 200)
    assert.equal(first.data.cached, false)
    assert.equal(first.data.explanation.source, 'model')
    assert.equal(first.data.explanation.model, 'qwen2.5:3b')
    assert.equal(first.data.explanation.fit, 'Strong fit')
    assert.match(first.data.explanation.summary, /out of 100/)
    assert.ok(first.data.explanation.strengths.length >= 1) // written by rules, always present
    assert.equal(chatCalls, before + 1)
    const again = await explain(rec.token, c.scoreId)
    assert.equal(again.data.cached, true)
    assert.equal(again.data.explanation.summary, first.data.explanation.summary)
    assert.equal(chatCalls, before + 1) // no second model call
    assert.equal((await explain(rec.token, c.scoreId, { refresh: true })).data.cached, false)
  })

  needsMl('the fit label comes from the rules, so a weak candidate is labelled weak', async () => {
    mode = 'good'
    const r = await explain(rec.token, byFile('Neha_Kulshreshtha_Resume.pdf').scoreId)
    assert.equal(r.data.explanation.fit, 'Weak fit')
  })

  needsMl('an answer that breaks the rules is rejected and the standard summary is shown, not saved', async () => {
    const c = byFile('Arpit_Dubey_Resume.pdf')
    mode = 'wrong-number'
    const before = chatCalls
    const r = await explain(rec.token, c.scoreId)
    assert.equal(r.data.explanation.source, 'template')
    assert.match(r.data.explanation.reason, /rejected \(number 99/)
    assert.equal(chatCalls, before + 2) // it asked twice before giving up
    assert.match(r.data.explanation.summary, /^It scores \d+ out of 100/)
    mode = 'good'
    const next = await explain(rec.token, c.scoreId)
    assert.equal(next.data.explanation.source, 'model') // the fallback was not cached
  })

  needsMl('invalid JSON from the model falls back to the standard summary', async () => {
    mode = 'bad-json'
    const r = await explain(rec.token, byFile('Neha_Kulshreshtha_Resume.pdf').scoreId, { refresh: true })
    assert.equal(r.data.explanation.source, 'template')
    assert.match(r.data.explanation.reason, /valid JSON/)
    mode = 'good'
  })

  needsMl('a model error falls back to the standard summary', async () => {
    mode = 'server-error'
    const r = await explain(rec.token, byFile('Ananya_Deshmukh_Resume.pdf').scoreId, { refresh: true })
    assert.equal(r.data.explanation.source, 'template')
    assert.match(r.data.explanation.reason, /status 500/)
    mode = 'good'
  })
})

describe('interview questions', () => {
  needsMl('questions come back with categories, from the model when it answers', async () => {
    mode = 'good'
    const r = await ask(rec.token, byFile('Neha_Kulshreshtha_Resume.pdf').scoreId)
    assert.equal(r.status, 200)
    assert.equal(r.data.questions.source, 'model')
    const items = r.data.questions.items
    assert.ok(items.length >= 4 && items.length <= 8)
    assert.ok(items.every((q) => q.text.endsWith('?') && q.category))
    assert.ok(items.some((q) => q.category === 'Close a gap'))
  })

  needsMl('questions are saved, and a refresh asks again', async () => {
    const c = byFile('Neha_Kulshreshtha_Resume.pdf')
    const before = chatCalls
    assert.equal((await ask(rec.token, c.scoreId)).data.cached, true)
    assert.equal(chatCalls, before)
    assert.equal((await ask(rec.token, c.scoreId, { refresh: true })).data.cached, false)
    assert.equal(chatCalls, before + 1)
  })

  needsMl('when the model is down the standard questions are shown', async () => {
    mode = 'server-error'
    const r = await ask(rec.token, byFile('Ananya_Deshmukh_Resume.pdf').scoreId)
    assert.equal(r.data.questions.source, 'template')
    assert.ok(r.data.questions.items.length >= 4)
    assert.match(r.data.questions.reason, /standard questions are shown/)
    mode = 'good'
  })
})

describe('access and privacy', () => {
  needsMl('only the owning recruiter can use it', async () => {
    const id = byFile('Ananya_Deshmukh_Resume.pdf').scoreId
    const other = await newRecruiter(stack, 'ai-other')
    assert.equal((await explain(other.token, id)).status, 404)
    assert.equal((await ask(other.token, id)).status, 404)
    assert.equal((await stack.call('POST', `/scores/${id}/explanation`)).status, 401)
    assert.equal((await explain(stack.adminToken, id)).status, 403)
    assert.equal((await explain(rec.token, 'not-an-id')).status, 404)
    assert.equal((await stack.call('GET', '/ai/status')).status, 401)
  })

  needsMl('no name, contact detail or school was ever sent to the model, or returned', async () => {
    mode = 'good'
    for (const f of FILES) {
      const c = byFile(f)
      await explain(rec.token, c.scoreId, { refresh: true })
      await ask(rec.token, c.scoreId, { refresh: true })
    }
    assert.ok(received.length >= 6)
    for (const body of received) assert.doesNotMatch(body, IDENTITY)
  })

  needsMl('a blind job gets answers with no identity in them either', async () => {
    const blind = (await stack.call('POST', '/jobs', { token: rec.token, body: { title: 'Data Analyst (blind)', description: job.description, requiredSkills: job.requiredSkills, minExperienceYears: 2, minEducationLevel: 'bachelor', blindScreeningEnabled: true } })).data.job
    await stack.call('POST', `/jobs/${blind._id}/resumes`, { token: rec.token, form: formWith(FILES, uploadsDir('Job4')) })
    const r = await waitForScored(stack, rec.token, blind._id, FILES.length)
    const from = received.length
    for (const c of r.candidates) {
      const e = await explain(rec.token, c.scoreId)
      const q = await ask(rec.token, c.scoreId)
      assert.doesNotMatch(JSON.stringify([e.data, q.data]), IDENTITY)
    }
    for (const body of received.slice(from)) assert.doesNotMatch(body, IDENTITY)
  })

  needsMl('the audit log records what was done, never the answer or the résumé', async () => {
    const { data } = await stack.call('GET', `/admin/audit-logs?jobId=${job._id}&limit=100`, { token: stack.adminToken })
    const actions = data.logs.map((l) => l.action)
    assert.ok(actions.includes('explanation_generated'))
    assert.ok(actions.includes('questions_generated'))
    const entry = data.logs.find((l) => l.action === 'explanation_generated' && l.metadata.source === 'model')
    assert.equal(entry.metadata.model, 'qwen2.5:3b')
    assert.ok(entry.metadata.durationMs >= 0)
    // The actor (the recruiter who clicked) is named in every entry; the candidate and the model's wording must not be.
    const text = JSON.stringify(data.logs.filter((l) => /explanation|questions/.test(l.action)).map((l) => ({ metadata: l.metadata, resumeId: l.resumeId })))
    assert.doesNotMatch(text, IDENTITY)
    assert.doesNotMatch(text, /required skills\./) // none of the model's wording
    assert.ok(data.actions.includes('explanation_generated'))
  })
})

describe('when no model is configured', () => {
  test('the standard summary and questions are served and the status says why', async () => {
    const off = await startStack({ env: { LLM_PROVIDER: 'off' } })
    try {
      if (!off.hasMl) return
      const r = await newRecruiter(off, 'ai-off')
      const jd = readJd('Job4', 'Job4_Data_Analyst_JD.txt')
      const ex = (await off.call('POST', '/jobs/extract-requirements', { token: r.token, body: { description: jd } })).data
      const j = (await off.call('POST', '/jobs', { token: r.token, body: { title: 'Data Analyst', description: jd, requiredSkills: ex.skills, minExperienceYears: 2, minEducationLevel: 'bachelor' } })).data.job
      await off.call('POST', `/jobs/${j._id}/resumes`, { token: r.token, form: formWith([FILES[0]], uploadsDir('Job4')) })
      const rank = await waitForScored(off, r.token, j._id, 1)
      const status = (await off.call('GET', '/ai/status', { token: r.token })).data
      assert.equal(status.ready, false)
      assert.match(status.reason, /switched off/)
      const e = (await off.call('POST', `/scores/${rank.candidates[0].scoreId}/explanation`, { token: r.token, body: {} })).data.explanation
      assert.equal(e.source, 'template')
      assert.match(e.summary, /^It scores \d+ out of 100/)
      assert.ok(['Strong fit', 'Possible fit', 'Weak fit'].includes(e.fit))
      const q = (await off.call('POST', `/scores/${rank.candidates[0].scoreId}/questions`, { token: r.token, body: {} })).data.questions
      assert.equal(q.source, 'template')
      assert.ok(q.items.length >= 4)
    } finally {
      await off.stop()
    }
  })

  test('asking for too many answers in a minute is refused', async () => {
    const small = await startStack({ env: { LLM_PROVIDER: 'off', AI_RATE_LIMIT: '3' } })
    try {
      if (!small.hasMl) return
      const r = await newRecruiter(small, 'ai-burst')
      const jd = readJd('Job4', 'Job4_Data_Analyst_JD.txt')
      const j = (await small.call('POST', '/jobs', { token: r.token, body: { title: 'Burst', description: jd, requiredSkills: ['SQL', 'Python'], minExperienceYears: 2, minEducationLevel: 'bachelor' } })).data.job
      await small.call('POST', `/jobs/${j._id}/resumes`, { token: r.token, form: formWith([FILES[0]], uploadsDir('Job4')) })
      const rank = await waitForScored(small, r.token, j._id, 1)
      const statuses = []
      for (let i = 0; i < 5; i += 1) statuses.push((await small.call('POST', `/scores/${rank.candidates[0].scoreId}/explanation`, { token: r.token, body: { refresh: true } })).status)
      assert.deepEqual(statuses, [200, 200, 200, 429, 429])
    } finally {
      await small.stop()
    }
  })
})
