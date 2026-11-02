// Integration tests: the real API, a real in-memory MongoDB and (when the Python environment is installed) the real ML service.
// Run with `npm test` in server/. Nothing here can reach the real database; see helpers/stack.mjs.
import test, { after, before, describe } from 'node:test'
import assert from 'node:assert/strict'
import { ADMIN, formWith, newRecruiter, readJd, startStack, uploadsDir, waitForScored } from './helpers/stack.mjs'
import { combine } from '../src/scoring.js'

let stack
before(async () => {
  stack = await startStack()
})
after(async () => {
  await stack?.stop()
})

const JD_FILE = 'Job1_Backend_Engineer_JD.txt'
const GOOD = ['Sawan_Baretha_Resume.pdf', 'Manoj_Lodhi_Resume.pdf', 'Neha_Sharma_Resume.pdf', 'Mayank_Nagar_Resume.docx', 'Mansi_Resume.pdf']
const SKILLS = ['REST APIs', 'Java', 'Spring Boot', 'PostgreSQL', 'Redis', 'Kafka', 'Docker', 'AWS']

const jobBody = (extra = {}) => ({
  title: 'Backend Engineer',
  description: readJd('Job1', JD_FILE),
  requiredSkills: SKILLS,
  minExperienceYears: 2,
  minEducationLevel: 'bachelor',
  ...extra,
})

async function makeJob(token, extra) {
  const res = await stack.call('POST', '/jobs', { token, body: jobBody(extra) })
  assert.equal(res.status, 201, JSON.stringify(res.data))
  return res.data.job
}

describe('authentication', () => {
  test('signup creates a recruiter and returns a token', async () => {
    const r = await newRecruiter(stack, 'signup')
    assert.equal(r.status, 201)
    assert.equal(r.user.role, 'recruiter')
    assert.ok(r.token)
    assert.equal(r.user.passwordHash, undefined)
  })

  test('signup ignores a role sent in the request', async () => {
    const res = await stack.call('POST', '/auth/signup', { body: { name: 'Sneaky', email: `sneaky-${Date.now()}@example.com`, password: 'secret123', role: 'admin' } })
    assert.equal(res.status, 201)
    assert.equal(res.data.user.role, 'recruiter')
  })

  test('a duplicate email is refused, whatever the letter case', async () => {
    const r = await newRecruiter(stack, 'dupe')
    const again = await stack.call('POST', '/auth/signup', { body: { name: 'Again', email: r.email.toUpperCase(), password: 'secret123' } })
    assert.equal(again.status, 409)
  })

  test('signup validates its input', async () => {
    assert.equal((await stack.call('POST', '/auth/signup', { body: { name: '', email: 'a@example.com', password: 'secret123' } })).status, 400)
    assert.equal((await stack.call('POST', '/auth/signup', { body: { name: 'A', email: 'a@example.com', password: '123' } })).status, 400)
    assert.equal((await stack.call('POST', '/auth/signup', { body: {} })).status, 400)
  })

  test('signup refuses a value that is not an email address', async () => {
    for (const email of ['hello', 'a@b', 'no spaces@example.com', '@example.com', 'a@@example.com', ['x@example.com'], 42]) {
      const res = await stack.call('POST', '/auth/signup', { body: { name: 'A', email, password: 'secret123' } })
      assert.equal(res.status, 400, JSON.stringify(email))
    }
    assert.equal((await stack.call('POST', '/auth/signup', { body: { name: 'A', email: 'a@example.com', password: ['x'] } })).status, 400)
  })

  test('login works, and a wrong password or unknown email gives the same 401', async () => {
    const r = await newRecruiter(stack, 'login')
    const ok = await stack.call('POST', '/auth/login', { body: { email: r.email, password: r.password } })
    assert.equal(ok.status, 200)
    assert.ok(ok.data.token)
    const wrong = await stack.call('POST', '/auth/login', { body: { email: r.email, password: 'wrong-password' } })
    const unknown = await stack.call('POST', '/auth/login', { body: { email: 'nobody@example.com', password: 'secret123' } })
    assert.equal(wrong.status, 401)
    assert.equal(unknown.status, 401)
    assert.equal(wrong.data.error, unknown.data.error)
  })

  test('/auth/me needs a valid token', async () => {
    const r = await newRecruiter(stack, 'me')
    assert.equal((await stack.call('GET', '/auth/me', { token: r.token })).data.user.email, r.email.toLowerCase())
    assert.equal((await stack.call('GET', '/auth/me')).status, 401)
    assert.equal((await stack.call('GET', '/auth/me', { token: 'not.a.token' })).status, 401)
  })

  test('protected routes reject anonymous requests', async () => {
    for (const [method, route] of [['GET', '/jobs'], ['POST', '/jobs'], ['GET', '/admin/users'], ['GET', '/admin/audit-logs']]) {
      assert.equal((await stack.call(method, route)).status, 401, `${method} ${route}`)
    }
  })
})

describe('roles and administration', () => {
  test('a recruiter cannot use admin routes, an admin can', async () => {
    const r = await newRecruiter(stack, 'role')
    assert.equal((await stack.call('GET', '/admin/users', { token: r.token })).status, 403)
    assert.equal((await stack.call('GET', '/admin/audit-logs', { token: r.token })).status, 403)
    assert.equal((await stack.call('GET', '/admin/stats', { token: r.token })).status, 403)
    const users = await stack.call('GET', '/admin/users', { token: stack.adminToken })
    assert.equal(users.status, 200)
    assert.ok(users.data.users.some((u) => u.email === ADMIN.email && u.role === 'admin'))
  })

  test('an admin cannot create jobs or upload (recruiter-only actions)', async () => {
    assert.equal((await stack.call('POST', '/jobs', { token: stack.adminToken, body: jobBody() })).status, 403)
  })

  test('an admin cannot change their own role or deactivate themselves', async () => {
    const users = (await stack.call('GET', '/admin/users', { token: stack.adminToken })).data.users
    const me = users.find((u) => u.email === ADMIN.email)
    assert.equal((await stack.call('PATCH', `/admin/users/${me.id}`, { token: stack.adminToken, body: { isActive: false } })).status, 409)
    assert.equal((await stack.call('PATCH', `/admin/users/${me.id}`, { token: stack.adminToken, body: { role: 'recruiter' } })).status, 409)
  })

  test('admin user changes are validated', async () => {
    const r = await newRecruiter(stack, 'valid')
    const patch = (body) => stack.call('PATCH', `/admin/users/${r.user.id}`, { token: stack.adminToken, body })
    assert.equal((await patch({})).status, 400)
    assert.equal((await patch({ role: 'superuser' })).status, 400)
    assert.equal((await patch({ isActive: 'no' })).status, 400)
    assert.equal((await stack.call('PATCH', '/admin/users/not-an-id', { token: stack.adminToken, body: { isActive: false } })).status, 404)
  })

  test('deactivating an account ends its session at once and blocks login; reactivating restores it', async () => {
    const r = await newRecruiter(stack, 'deact')
    const off = await stack.call('PATCH', `/admin/users/${r.user.id}`, { token: stack.adminToken, body: { isActive: false } })
    assert.equal(off.status, 200)
    assert.equal((await stack.call('GET', '/jobs', { token: r.token })).status, 401)
    assert.equal((await stack.call('POST', '/auth/login', { body: { email: r.email, password: r.password } })).status, 403)
    await stack.call('PATCH', `/admin/users/${r.user.id}`, { token: stack.adminToken, body: { isActive: true } })
    assert.equal((await stack.call('GET', '/jobs', { token: r.token })).status, 200)
  })

  test('promoting a recruiter to admin gives access to admin routes', async () => {
    const r = await newRecruiter(stack, 'promote')
    await stack.call('PATCH', `/admin/users/${r.user.id}`, { token: stack.adminToken, body: { role: 'admin' } })
    assert.equal((await stack.call('GET', '/admin/users', { token: r.token })).status, 200)
  })
})

describe('jobs', () => {
  test('creating a job validates title, skills, weights and requirements', async () => {
    const r = await newRecruiter(stack, 'jobs')
    const bad = async (extra, label) => assert.equal((await stack.call('POST', '/jobs', { token: r.token, body: jobBody(extra) })).status, 400, label)
    await bad({ title: '' }, 'no title')
    await bad({ description: '  ' }, 'no description')
    await bad({ requiredSkills: [] }, 'no skills')
    await bad({ scoringWeights: { skills: 2, text: 0 } }, 'weight above 1')
    await bad({ scoringWeights: { skills: 0, experience: 0, education: 0, text: 0 } }, 'all-zero weights')
    await bad({ minEducationLevel: 'wizard' }, 'unknown level')
    await bad({ minExperienceYears: 99 }, 'impossible experience')
    await bad({ minExperienceYears: -1 }, 'negative experience')
    await bad({ scoringWeights: { skills: 0, experience: 1, education: 0, text: 0 }, minExperienceYears: 0, minEducationLevel: 'none' }, 'all weight on parts the job does not use')
  })

  test('a new job gets the recommended weights and de-duplicated skills', async () => {
    const r = await newRecruiter(stack, 'defaults')
    const job = await makeJob(r.token, { requiredSkills: ['Java', ' Java ', 'Docker', ''] })
    assert.deepEqual(job.requiredSkills, ['Java', 'Docker'])
    assert.deepEqual(job.scoringWeights, { skills: 0.4, experience: 0.25, education: 0.15, text: 0.2 })
    assert.equal(job.blindScreeningEnabled, false)
  })

  test('recruiters only ever see their own jobs', async () => {
    const a = await newRecruiter(stack, 'owner')
    const b = await newRecruiter(stack, 'other')
    const job = await makeJob(a.token)
    assert.ok((await stack.call('GET', '/jobs', { token: a.token })).data.jobs.some((j) => j._id === job._id))
    assert.ok(!(await stack.call('GET', '/jobs', { token: b.token })).data.jobs.some((j) => j._id === job._id))
    for (const [method, route, body] of [
      ['GET', `/jobs/${job._id}`],
      ['GET', `/jobs/${job._id}/ranking`],
      ['GET', `/jobs/${job._id}/analytics`],
      ['PUT', `/jobs/${job._id}`, jobBody()],
      ['PATCH', `/jobs/${job._id}/weights`, { skills: 1, text: 0 }],
      ['DELETE', `/jobs/${job._id}`],
    ]) {
      assert.equal((await stack.call(method, route, { token: b.token, body })).status, 404, `${method} ${route}`)
    }
    assert.equal((await stack.call('GET', '/jobs/not-an-id', { token: a.token })).status, 404)
  })

  test('a job can be edited and deleted', async () => {
    const r = await newRecruiter(stack, 'edit')
    const job = await makeJob(r.token)
    const put = await stack.call('PUT', `/jobs/${job._id}`, { token: r.token, body: jobBody({ title: 'Senior Backend Engineer', minExperienceYears: 4 }) })
    assert.equal(put.status, 200)
    assert.equal(put.data.job.title, 'Senior Backend Engineer')
    assert.equal(put.data.job.minExperienceYears, 4)
    assert.equal((await stack.call('DELETE', `/jobs/${job._id}`, { token: r.token })).data.deleted, true)
    assert.equal((await stack.call('GET', `/jobs/${job._id}`, { token: r.token })).status, 404)
  })

  test('weights are validated and rescaled to add up to 100%', async () => {
    const r = await newRecruiter(stack, 'weights')
    const job = await makeJob(r.token)
    const ok = await stack.call('PATCH', `/jobs/${job._id}/weights`, { token: r.token, body: { skills: 0.6, experience: 0.6, education: 0.6, text: 0.6 } })
    assert.equal(ok.status, 200)
    assert.deepEqual(ok.data.scoringWeights, { skills: 0.25, experience: 0.25, education: 0.25, text: 0.25 })
    assert.equal((await stack.call('PATCH', `/jobs/${job._id}/weights`, { token: r.token, body: { skills: -1, text: 1 } })).status, 400)
    assert.equal((await stack.call('PATCH', `/jobs/${job._id}/weights`, { token: r.token, body: { skills: 0, experience: 0, education: 0, text: 0 } })).status, 400)
  })

  test('the jobs list reports counts', async () => {
    const r = await newRecruiter(stack, 'stats')
    await makeJob(r.token)
    const { data } = await stack.call('GET', '/jobs', { token: r.token })
    assert.equal(data.stats.totalJobs, 1)
    assert.equal(data.stats.totalResumes, 0)
    assert.equal(data.stats.averageScore, null)
  })
})

describe('upload, scoring and ranking (needs the ML service)', () => {
  let rec
  let job
  let ranking

  before(async function () {
    if (!stack.hasMl) return
    rec = await newRecruiter(stack, 'pipeline')
    job = await makeJob(rec.token)
    const up = await stack.call('POST', `/jobs/${job._id}/resumes`, { token: rec.token, form: formWith(GOOD, uploadsDir('Job1')) })
    assert.equal(up.status, 202)
    assert.equal(up.data.uploaded, GOOD.length)
    ranking = await waitForScored(stack, rec.token, job._id, GOOD.length)
  })

  const needsMl = (name, fn) => test(name, { skip: process.env.SKIP_ML === '1' }, async (t) => (stack.hasMl ? fn(t) : t.skip('ML service environment not installed')))

  needsMl('requirements are extracted from a pasted description', async () => {
    const res = await stack.call('POST', '/jobs/extract-requirements', { token: rec.token, body: { description: readJd('Job1', JD_FILE) } })
    assert.equal(res.status, 200)
    assert.ok(res.data.skills.includes('Java') && res.data.skills.includes('Spring Boot'))
    assert.equal(res.data.minExperienceYears, 2)
    assert.equal(res.data.minEducationLevel, 'bachelor')
    assert.equal((await stack.call('POST', '/jobs/extract-requirements', { token: rec.token, body: { description: 'too short' } })).status, 400)
  })

  needsMl('every uploaded resume is scored and ranked best first', async () => {
    assert.equal(ranking.candidates.length, GOOD.length)
    const scores = ranking.candidates.map((c) => c.overallScore)
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a))
    assert.deepEqual(ranking.candidates.map((c) => c.rank), GOOD.map((_, i) => i + 1))
    for (const c of ranking.candidates) {
      for (const k of ['overallScore', 'skillScore', 'textScore']) assert.ok(c[k] >= 0 && c[k] <= 100, `${c.fileName} ${k}`)
    }
  })

  needsMl('the best-fit résumé ranks first, a partial fit last, and the order matches the answer key', async () => {
    assert.equal(ranking.candidates[0].candidateName, 'Sawan Baretha')
    assert.equal(ranking.candidates.at(-1).fileName, 'Mayank_Nagar_Resume.docx') // a 0.8-year candidate: uploads/ANSWER_KEY.md
    const order = ranking.candidates.map((c) => c.fileName.replace('_Resume.pdf', '').replace('_Resume.docx', ''))
    assert.ok(order.indexOf('Manoj_Lodhi') < order.indexOf('Mansi'), 'a tailored résumé should still beat an unrelated field')
  })

  needsMl('parsed fields come back with the ranking', async () => {
    const top = ranking.candidates[0]
    assert.ok(top.matchedSkills.length >= 6)
    assert.ok(top.contact.email.endsWith('@example.com'))
    assert.match(top.contact.phone, /^\+91/)
    assert.equal(top.highestEducation, 'bachelor')
    assert.ok(top.totalExperienceYears >= 4)
    assert.ok(top.experienceDetails.length >= 1)
    assert.ok(top.summary.length > 10)
  })

  needsMl('a Word file is parsed like a PDF', async () => {
    const docx = ranking.candidates.find((c) => c.fileName === 'Mayank_Nagar_Resume.docx')
    assert.equal(docx.fileType, 'docx')
    assert.ok(docx.candidateName)
  })

  needsMl('each total equals the weighted combination of its parts', async () => {
    const weights = { skills: 0.4, experience: 0.25, education: 0.15, text: 0.2 }
    for (const c of ranking.candidates) {
      const { overall } = combine(weights, { skills: c.skillScore, experience: c.experienceScore, education: c.educationScore, text: c.textScore })
      assert.ok(Math.abs(overall - c.overallScore) <= 1, `${c.fileName}: ${overall} vs ${c.overallScore}`)
    }
  })

  needsMl('changing the weights re-ranks instantly from the stored parts', async () => {
    const res = await stack.call('PATCH', `/jobs/${job._id}/weights`, { token: rec.token, body: { skills: 1, experience: 0, education: 0, text: 0 } })
    assert.equal(res.status, 200)
    const after = (await stack.call('GET', `/jobs/${job._id}/ranking`, { token: rec.token })).data
    for (const c of after.candidates) assert.equal(c.overallScore, c.skillScore, c.fileName)
    await stack.call('PATCH', `/jobs/${job._id}/weights`, { token: rec.token, body: { skills: 0.4, experience: 0.25, education: 0.15, text: 0.2 } })
  })

  needsMl('raising the minimum experience lowers experience scores without calling the ML service', async () => {
    const before = (await stack.call('GET', `/jobs/${job._id}/ranking`, { token: rec.token })).data.candidates.find((c) => c.candidateName === 'Sawan Baretha')
    const put = await stack.call('PUT', `/jobs/${job._id}`, { token: rec.token, body: jobBody({ minExperienceYears: 20 }) })
    assert.equal(put.status, 200)
    const after = await waitForScored(stack, rec.token, job._id, GOOD.length)
    const sawan = after.candidates.find((c) => c.candidateName === 'Sawan Baretha')
    assert.ok(sawan.experienceScore < before.experienceScore)
    await stack.call('PUT', `/jobs/${job._id}`, { token: rec.token, body: jobBody() })
    await waitForScored(stack, rec.token, job._id, GOOD.length)
  })

  needsMl('shortlisting and rejecting is saved and validated', async () => {
    const top = (await stack.call('GET', `/jobs/${job._id}/ranking`, { token: rec.token })).data.candidates[0]
    assert.equal((await stack.call('PATCH', `/scores/${top.scoreId}/status`, { token: rec.token, body: { status: 'shortlisted' } })).status, 200)
    assert.equal((await stack.call('PATCH', `/scores/${top.scoreId}/status`, { token: rec.token, body: { status: 'hired' } })).status, 400)
    const other = await newRecruiter(stack, 'intruder')
    assert.equal((await stack.call('PATCH', `/scores/${top.scoreId}/status`, { token: other.token, body: { status: 'rejected' } })).status, 404)
    const again = (await stack.call('GET', `/jobs/${job._id}/ranking`, { token: rec.token })).data.candidates[0]
    assert.equal(again.status, 'shortlisted')
  })

  needsMl('analytics counts match the ranking', async () => {
    const { data } = await stack.call('GET', `/jobs/${job._id}/analytics`, { token: rec.token })
    assert.equal(data.funnel.uploaded, GOOD.length)
    assert.equal(data.funnel.scored, GOOD.length)
    assert.equal(data.funnel.failed, 0)
    assert.equal(data.scoreDistribution.reduce((a, b) => a + b.count, 0), GOOD.length)
  })

  needsMl('a resume file can be opened by its owner only', async () => {
    const top = ranking.candidates[0]
    const own = await fetch(`${stack.base}/resumes/${top.resumeId}/file`, { headers: { Authorization: `Bearer ${rec.token}` } })
    assert.equal(own.status, 200)
    assert.equal(own.headers.get('content-type'), 'application/pdf')
    assert.ok((await own.arrayBuffer()).byteLength > 1000)
    const other = await newRecruiter(stack, 'snoop')
    assert.equal((await fetch(`${stack.base}/resumes/${top.resumeId}/file`, { headers: { Authorization: `Bearer ${other.token}` } })).status, 404)
    assert.equal((await fetch(`${stack.base}/resumes/${top.resumeId}/file`)).status, 401)
  })

  needsMl('deleting a resume removes it and its score', async () => {
    const r = await newRecruiter(stack, 'delete')
    const j = await makeJob(r.token)
    const up = await stack.call('POST', `/jobs/${j._id}/resumes`, { token: r.token, form: formWith(GOOD.slice(0, 2), uploadsDir('Job1')) })
    const rank = await waitForScored(stack, r.token, j._id, 2)
    const victim = rank.candidates[1]
    assert.equal(up.status, 202)
    assert.equal((await stack.call('DELETE', `/resumes/${victim.resumeId}`, { token: r.token })).data.deleted, true)
    const left = (await stack.call('GET', `/jobs/${j._id}/ranking`, { token: r.token })).data
    assert.equal(left.candidates.length, 1)
  })
})

describe('upload validation and failures', () => {
  test('only PDF and Word files are accepted', async () => {
    const r = await newRecruiter(stack, 'filetype')
    const job = await makeJob(r.token)
    const form = new FormData()
    form.append('resumes', new Blob(['plain text'], { type: 'text/plain' }), 'resume.txt')
    const res = await stack.call('POST', `/jobs/${job._id}/resumes`, { token: r.token, form })
    assert.equal(res.status, 400)
    assert.match(res.data.error, /not a PDF or Word/)
  })

  test('an upload with no files is refused', async () => {
    const r = await newRecruiter(stack, 'nofiles')
    const job = await makeJob(r.token)
    const res = await stack.call('POST', `/jobs/${job._id}/resumes`, { token: r.token, form: new FormData() })
    assert.equal(res.status, 400)
  })

  test('uploading into someone else’s job is refused', async () => {
    const a = await newRecruiter(stack, 'upown')
    const b = await newRecruiter(stack, 'upother')
    const job = await makeJob(a.token)
    const res = await stack.call('POST', `/jobs/${job._id}/resumes`, { token: b.token, form: formWith([GOOD[0]], uploadsDir('Job1')) })
    assert.equal(res.status, 404)
  })

  test('a corrupt file fails on its own and does not stop the others', { skip: process.env.SKIP_ML === '1' }, async (t) => {
    if (!stack.hasMl) return t.skip('ML service environment not installed')
    const r = await newRecruiter(stack, 'corrupt')
    const job = await makeJob(r.token)
    const form = formWith([GOOD[0]], uploadsDir('Job1'))
    form.append('resumes', new Blob(['%PDF-1.4 this is not really a pdf'], { type: 'application/pdf' }), 'broken.pdf')
    const up = await stack.call('POST', `/jobs/${job._id}/resumes`, { token: r.token, form })
    assert.equal(up.status, 202)
    const ids = up.data.resumes.map((x) => x.id).join(',')
    let statuses
    for (let i = 0; i < 240; i += 1) {
      statuses = (await stack.call('GET', `/jobs/${job._id}/resumes?ids=${ids}`, { token: r.token })).data.resumes.map((x) => x.parseStatus)
      if (statuses.every((s) => s === 'parsed' || s === 'failed')) break
      await new Promise((res) => setTimeout(res, 500))
    }
    assert.deepEqual([...statuses].sort(), ['failed', 'parsed'])
    const ranking = (await stack.call('GET', `/jobs/${job._id}/ranking`, { token: r.token })).data
    assert.equal(ranking.candidates.length, 1)
    assert.equal(ranking.processing.length, 1)
    assert.ok(ranking.processing[0].error)
  })
})

describe('blind screening, fairness and audit (needs the ML service)', () => {
  const state = {}

  before(async () => {
    if (!stack.hasMl) return
    state.rec = await newRecruiter(stack, 'blind')
    state.job = await makeJob(state.rec.token, { blindScreeningEnabled: true })
    await stack.call('POST', `/jobs/${state.job._id}/resumes`, { token: state.rec.token, form: formWith(GOOD.slice(0, 3), uploadsDir('Job1')) })
    state.ranking = await waitForScored(stack, state.rec.token, state.job._id, 3)
  })

  const needsMl = (name, fn) => test(name, async (t) => (stack.hasMl ? fn(t) : t.skip('ML service environment not installed')))

  needsMl('a blind job hides names, file names and contact details', async () => {
    for (const c of state.ranking.candidates) {
      assert.equal(c.candidateName, `Candidate #${c.rank}`)
      assert.equal(c.fileName, 'Hidden in blind screening')
      assert.equal(c.contact, null)
    }
    assert.doesNotMatch(JSON.stringify(state.ranking), /Sawan|Baretha|example\.com|\+91/)
  })

  needsMl('school names are masked until the candidate is shortlisted', async () => {
    const text = JSON.stringify(state.ranking.candidates.map((c) => [c.education, c.educationDetails]))
    assert.match(text, /accredited institution/)
    assert.doesNotMatch(text, /Technological|University|Institute of Technology/)
  })

  needsMl('the resume file stays locked until the candidate is shortlisted', async () => {
    const top = state.ranking.candidates[0]
    const url = `${stack.base}/resumes/${top.resumeId}/file`
    const headers = { Authorization: `Bearer ${state.rec.token}` }
    assert.equal((await fetch(url, { headers })).status, 403)
    await stack.call('PATCH', `/scores/${top.scoreId}/status`, { token: state.rec.token, body: { status: 'shortlisted' } })
    assert.equal((await fetch(url, { headers })).status, 200)
    const after = (await stack.call('GET', `/jobs/${state.job._id}/ranking`, { token: state.rec.token })).data.candidates.find((c) => c.resumeId === top.resumeId)
    assert.equal(after.candidateName, 'Sawan Baretha')
    assert.equal(after.fileName, 'Sawan_Baretha_Resume.pdf')
    assert.match(after.contact.email, /@example\.com$/)
    // Everyone who was not shortlisted stays anonymous.
    const rest = (await stack.call('GET', `/jobs/${state.job._id}/ranking`, { token: state.rec.token })).data.candidates.filter((c) => c.status !== 'shortlisted')
    for (const c of rest) assert.match(c.candidateName, /^Candidate #\d+$/)
  })

  needsMl('the fairness indicator counts identity fields removed before scoring', async () => {
    const { data } = await stack.call('GET', `/jobs/${state.job._id}/fairness-score`, { token: state.rec.token })
    assert.equal(data.blindScreeningEnabled, true)
    assert.equal(data.resumesChecked, 3)
    assert.ok(data.fieldsDetected > 0)
    assert.equal(data.percentExcluded, 100)
    assert.equal(data.byField.name.excluded, 3)
  })

  needsMl('the audit log records the work, and blind jobs never store identities in it', async () => {
    const { status, data } = await stack.call('GET', `/admin/audit-logs?jobId=${state.job._id}&limit=100`, { token: stack.adminToken })
    assert.equal(status, 200)
    const actions = new Set(data.logs.map((l) => l.action))
    for (const a of ['job_created', 'resumes_uploaded', 'score_computed', 'candidate_status_changed']) assert.ok(actions.has(a), `missing ${a}`)
    assert.doesNotMatch(JSON.stringify(data.logs), /Sawan|Baretha|Manoj|Lodhi|_Resume\.pdf/)
    const reveal = data.logs.find((l) => l.action === 'candidate_status_changed')
    assert.equal(reveal.metadata.identityRevealed, true)
  })

  needsMl('score runs are logged with the parts and the time taken', async () => {
    const { data } = await stack.call('GET', '/admin/audit-logs?action=score_computed&limit=5', { token: stack.adminToken })
    const entry = data.logs[0]
    assert.ok(entry.metadata.durationMs >= 0)
    assert.ok(entry.metadata.scores || entry.metadata.skillScore !== undefined || entry.metadata.overallScore !== undefined)
  })

  test('audit log filters are validated and system stats respond', async () => {
    assert.equal((await stack.call('GET', '/admin/audit-logs?action=nonsense', { token: stack.adminToken })).status, 400)
    assert.equal((await stack.call('GET', '/admin/audit-logs?jobId=nope', { token: stack.adminToken })).status, 400)
    assert.equal((await stack.call('GET', '/admin/audit-logs?from=yesterday', { token: stack.adminToken })).status, 400)
    const stats = await stack.call('GET', '/admin/stats', { token: stack.adminToken })
    assert.equal(stats.status, 200)
    assert.ok(stats.data.users.total >= 2)
    assert.equal(stats.data.daily.length, 14)
  })
})

describe('when the ML service is down', () => {
  test('requirement extraction reports it instead of crashing', async () => {
    const down = await (await import('./helpers/stack.mjs')).startStack({ ml: false })
    try {
      const r = await newRecruiter(down, 'down')
      const res = await down.call('POST', '/jobs/extract-requirements', { token: r.token, body: { description: readJd('Job1', JD_FILE) } })
      assert.equal(res.status, 503)
      assert.match(res.data.error, /not running/)
      // The rest of the app keeps working without it.
      const job = await down.call('POST', '/jobs', { token: r.token, body: jobBody() })
      assert.equal(job.status, 201)
    } finally {
      await down.stop()
    }
  })
})
