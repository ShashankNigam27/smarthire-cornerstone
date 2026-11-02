// Server-side pagination, filtering and sorting of the ranking, through the real API with the real scoring service.
// Every answer is cross-checked against the same data computed independently from the full, unpaged list.
import test, { after, before, describe } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { formWith, newRecruiter, readJd, startStack, uploadsDir, waitForScored } from './helpers/stack.mjs'

const FILES = fs.readdirSync(uploadsDir('Job1')).filter((f) => /_Resume\.(pdf|docx)$/.test(f)) // 20 résumés
const LEVEL = { diploma: 1, bachelor: 2, master: 3, phd: 4 }

let stack
let rec
let job
let all // the full, unpaged ranking
const get = (qs, token = rec.token, id = job._id) => stack.call('GET', `/jobs/${id}/ranking${qs ? `?${qs}` : ''}`, { token })
const idsOf = (r) => r.candidates.map((c) => c.resumeId)

before(async () => {
  stack = await startStack()
  if (!stack.hasMl) return
  rec = await newRecruiter(stack, 'page')
  const jd = readJd('Job1', 'Job1_Backend_Engineer_JD.txt')
  const ex = (await stack.call('POST', '/jobs/extract-requirements', { token: rec.token, body: { description: jd } })).data
  job = (await stack.call('POST', '/jobs', { token: rec.token, body: { title: 'Backend Engineer', description: jd, requiredSkills: ex.skills, minExperienceYears: ex.minExperienceYears, minEducationLevel: ex.minEducationLevel } })).data.job
  await stack.call('POST', `/jobs/${job._id}/resumes`, { token: rec.token, form: formWith(FILES, uploadsDir('Job1')) })
  await waitForScored(stack, rec.token, job._id, FILES.length)
  all = (await get('')).data
})
after(async () => stack?.stop())

const needsMl = (name, fn) => test(name, async (t) => (stack.hasMl ? fn(t) : t.skip('ML service environment not installed')))

describe('paging', () => {
  needsMl('with no limit everything comes back, as before, with the totals filled in', async () => {
    assert.equal(all.candidates.length, FILES.length)
    assert.deepEqual([all.total, all.page, all.pages], [FILES.length, 1, 1])
    assert.deepEqual(all.candidates.map((c) => c.rank), FILES.map((_, i) => i + 1))
    assert.equal(all.counts.all, FILES.length)
  })

  needsMl('pages add up to the full list, in order, with the whole-job rank kept', async () => {
    const seen = []
    for (let p = 1; p <= 4; p += 1) {
      const { status, data } = await get(`page=${p}&limit=6`)
      assert.equal(status, 200)
      assert.deepEqual([data.total, data.pages, data.page, data.limit], [FILES.length, 4, p, 6])
      assert.equal(data.candidates.length, p < 4 ? 6 : 2)
      seen.push(...data.candidates)
    }
    assert.deepEqual(seen.map((c) => c.resumeId), idsOf(all))
    assert.deepEqual(seen.map((c) => c.rank), FILES.map((_, i) => i + 1))
  })

  needsMl('a candidate on a page is identical to the same candidate in the full list', async () => {
    const page = (await get('page=2&limit=5')).data
    for (const c of page.candidates) assert.deepEqual(c, all.candidates.find((x) => x.resumeId === c.resumeId))
  })

  needsMl('a page past the end shows the last page', async () => {
    const r = (await get('page=99&limit=6')).data
    assert.equal(r.page, 4)
    assert.equal(r.candidates.length, 2)
  })

  needsMl('a page carries far less data than the whole list', async () => {
    const full = JSON.stringify((await get('')).data).length
    const one = JSON.stringify((await get('page=1&limit=5')).data).length
    assert.ok(one < full * 0.5, `${one} bytes against ${full}`)
  })

  needsMl('the processing list and the job come with every page', async () => {
    const r = (await get('page=1&limit=3')).data
    assert.deepEqual(r.processing, [])
    assert.equal(r.job._id, job._id)
  })
})

describe('sorting and filtering agree with an independent calculation', () => {
  needsMl('sort orders', async () => {
    const asc = (await get('sort=score-asc&limit=20')).data
    assert.deepEqual(idsOf(asc), [...idsOf(all)].reverse())
    const byName = (await get('sort=name&limit=20')).data
    const expected = [...all.candidates].sort((a, b) => a.candidateName.localeCompare(b.candidateName) || a.rank - b.rank).map((c) => c.resumeId)
    assert.deepEqual(idsOf(byName), expected)
    const bySkills = (await get('sort=skills&limit=20')).data
    const skillsExpected = [...all.candidates].sort((a, b) => b.matchedSkills.length - a.matchedSkills.length || a.rank - b.rank).map((c) => c.resumeId)
    assert.deepEqual(idsOf(bySkills), skillsExpected)
  })

  needsMl('score range', async () => {
    const r = (await get('minScore=40&maxScore=80&limit=20')).data
    const expected = all.candidates.filter((c) => c.overallScore >= 40 && c.overallScore <= 80)
    assert.deepEqual(idsOf(r), expected.map((c) => c.resumeId))
    assert.equal(r.total, expected.length)
    assert.ok(expected.length > 0 && expected.length < all.candidates.length)
  })

  needsMl('experience range, including that no experience found is excluded', async () => {
    const r = (await get('minYears=2&maxYears=3&limit=20')).data
    const expected = all.candidates.filter((c) => c.totalExperienceYears !== null && c.totalExperienceYears >= 2 && c.totalExperienceYears <= 3)
    assert.deepEqual(idsOf(r), expected.map((c) => c.resumeId))
    assert.ok(expected.length > 0)
  })

  needsMl('minimum education means that level or higher', async () => {
    const r = (await get('minEdu=bachelor&limit=20')).data
    const expected = all.candidates.filter((c) => c.highestEducation !== null && LEVEL[c.highestEducation] >= LEVEL.bachelor)
    assert.deepEqual(idsOf(r), expected.map((c) => c.resumeId))
  })

  needsMl('required skill and text search', async () => {
    const skill = all.candidates[0].matchedSkills[0]
    const withSkill = (await get(`skill=${encodeURIComponent(skill)}&limit=20`)).data
    assert.deepEqual(idsOf(withSkill), all.candidates.filter((c) => c.matchedSkills.includes(skill)).map((c) => c.resumeId))
    const byName = (await get('q=sawan&limit=20')).data
    assert.deepEqual(byName.candidates.map((c) => c.candidateName), ['Sawan Baretha'])
    const byFile = (await get('q=Mansi_Resume&limit=20')).data
    assert.equal(byFile.total, 1)
    assert.equal((await get('q=zzzzzz')).data.total, 0)
  })

  needsMl('filters combine with paging, and the whole-job rank is kept', async () => {
    const r = (await get('minScore=30&sort=name&page=2&limit=4')).data
    const matching = all.candidates.filter((c) => c.overallScore >= 30).sort((a, b) => a.candidateName.localeCompare(b.candidateName) || a.rank - b.rank)
    assert.deepEqual(idsOf(r), matching.slice(4, 8).map((c) => c.resumeId))
    assert.deepEqual(r.candidates.map((c) => c.rank), matching.slice(4, 8).map((c) => c.rank))
    assert.equal(r.total, matching.length)
  })

  needsMl('the ids option returns just those candidates', async () => {
    const pick = [all.candidates[7], all.candidates[2]]
    const r = (await get(`ids=${pick.map((c) => c.resumeId).join(',')}`)).data
    assert.deepEqual(idsOf(r), [all.candidates[2].resumeId, all.candidates[7].resumeId])
    assert.deepEqual(r.candidates.map((c) => c.rank), [3, 8])
  })

  needsMl('status tabs and their counts', async () => {
    const [a, b] = [all.candidates[0], all.candidates[4]]
    await stack.call('PATCH', `/scores/${a.scoreId}/status`, { token: rec.token, body: { status: 'shortlisted' } })
    await stack.call('PATCH', `/scores/${b.scoreId}/status`, { token: rec.token, body: { status: 'rejected' } })
    const short = (await get('status=shortlisted&limit=10')).data
    assert.deepEqual(idsOf(short), [a.resumeId])
    assert.deepEqual(short.counts, { all: FILES.length, shortlisted: 1, under_review: 0, rejected: 1 })
    assert.equal(short.candidates[0].rank, 1)
    assert.deepEqual(idsOf((await get('status=rejected&limit=10')).data), [b.resumeId])
    assert.equal((await get('status=pending&limit=20')).data.total, FILES.length - 2)
    // counts are over the whole job, whatever filter or page is asked for
    assert.deepEqual((await get('minScore=90&limit=2')).data.counts.all, FILES.length)
    await stack.call('PATCH', `/scores/${a.scoreId}/status`, { token: rec.token, body: { status: 'pending' } })
    await stack.call('PATCH', `/scores/${b.scoreId}/status`, { token: rec.token, body: { status: 'pending' } })
  })
})

describe('input and access', () => {
  needsMl('bad input is refused with a message', async () => {
    for (const qs of ['page=0', 'page=abc', 'limit=0', 'limit=101', 'limit=1.5', 'sort=rank', 'status=hired', 'minEdu=none', 'minEdu=constructor', 'minScore=-5', 'maxScore=500', 'minScore=90&maxScore=10', 'minYears=5&maxYears=1', 'q=a&q=b']) {
      const r = await get(qs)
      assert.equal(r.status, 400, qs)
      assert.ok(r.data.error, qs)
    }
  })

  needsMl('empty values are ignored', async () => {
    const r = await get('page=&limit=&sort=&status=&q=')
    assert.equal(r.status, 200)
    assert.equal(r.data.candidates.length, FILES.length)
  })

  needsMl('only the owner can page through a ranking', async () => {
    const other = await newRecruiter(stack, 'page-other')
    assert.equal((await get('page=1&limit=5', other.token)).status, 404)
    assert.equal((await stack.call('GET', `/jobs/${job._id}/ranking?page=1&limit=5`)).status, 401)
  })
})

describe('blind screening', () => {
  needsMl('search and the name sort use the masked names, so real names cannot leak', async () => {
    const blindJob = (await stack.call('POST', '/jobs', { token: rec.token, body: { title: 'Blind', description: job.description, requiredSkills: job.requiredSkills, minExperienceYears: 2, minEducationLevel: 'bachelor', blindScreeningEnabled: true } })).data.job
    // Sawan Baretha has to be in this batch, or "his name is not searchable" proves nothing.
    const blindFiles = ['Sawan_Baretha_Resume.pdf', ...FILES.filter((f) => f !== 'Sawan_Baretha_Resume.pdf').slice(0, 7)]
    await stack.call('POST', `/jobs/${blindJob._id}/resumes`, { token: rec.token, form: formWith(blindFiles, uploadsDir('Job1')) })
    const full = (await waitForScored(stack, rec.token, blindJob._id, 8))
    const real = all.candidates.find((c) => c.candidateName === 'Sawan Baretha')
    const bget = (qs) => get(qs, rec.token, blindJob._id)

    assert.equal((await bget('q=Sawan')).data.total, 0) // the real name is not searchable
    assert.equal((await bget('q=Baretha')).data.total, 0)
    assert.equal((await bget('q=Sawan_Baretha_Resume')).data.total, 0) // nor the file name
    assert.equal((await bget('q=candidate%20%231')).data.total, 1) // "Candidate #1"

    // the name sort orders the masked names ("Candidate #1", "#2" ...), which says nothing about the real ones
    const byName = (await bget('sort=name&limit=8')).data
    assert.deepEqual(byName.candidates.map((c) => c.candidateName), [...full.candidates.map((c) => c.candidateName)].sort((a, b) => a.localeCompare(b)))
    assert.doesNotMatch(JSON.stringify(byName.candidates.map((c) => [c.candidateName, c.fileName, c.contact])), /Sawan|Baretha|@example\.com/)

    // once shortlisted, the person is revealed and becomes searchable
    const top = full.candidates.find((c) => c.rank === 1)
    await stack.call('PATCH', `/scores/${top.scoreId}/status`, { token: rec.token, body: { status: 'shortlisted' } })
    const shown = (await bget('q=Sawan')).data
    assert.deepEqual(shown.candidates.map((c) => c.candidateName), ['Sawan Baretha'])
    assert.ok(real)
  })
})
