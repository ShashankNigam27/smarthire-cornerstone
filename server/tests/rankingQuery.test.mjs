// Server-side filtering, sorting and paging of the ranking. Pure functions: no database, no network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_LIMIT, applyQuery, parseQuery, statusCounts } from '../src/rankingQuery.js'

// 12 candidates, best first. Rank is the position in the whole job.
const rows = Array.from({ length: 12 }, (_, i) => ({
  id: `id${i + 1}`,
  rank: i + 1,
  name: `Person ${String.fromCharCode(76 - i)}`, // Person L .. Person A: name order is the reverse of rank order
  fileName: `file${i + 1}.pdf`,
  skills: i % 2 === 0 ? ['SQL', 'Python', 'Excel'] : ['SQL', 'Docker'],
  matched: i < 3 ? ['SQL', 'Python', 'Excel'] : i < 8 ? ['SQL', 'Python'] : ['SQL'],
  status: i === 0 ? 'shortlisted' : i === 1 ? 'rejected' : i === 2 ? 'under_review' : 'pending',
  overall: 96 - i * 6,
  years: i === 11 ? null : i,
  education: i < 4 ? 'master' : i < 9 ? 'bachelor' : null,
}))
const run = (q) => {
  const parsed = parseQuery(q)
  assert.ok(parsed.value, JSON.stringify(parsed))
  return applyQuery(rows, parsed.value)
}
const ids = (r) => r.items.map((c) => c.id)

test('without a limit nothing is paged: every candidate comes back, best first', () => {
  const r = run({})
  assert.equal(r.items.length, 12)
  assert.equal(r.total, 12)
  assert.deepEqual([r.page, r.pages], [1, 1])
  assert.equal(r.items[0].id, 'id1')
})

test('pages are cut from the sorted list and add up to everything', () => {
  const p1 = run({ page: '1', limit: '5' })
  const p2 = run({ page: '2', limit: '5' })
  const p3 = run({ page: '3', limit: '5' })
  assert.deepEqual([ids(p1).length, ids(p2).length, ids(p3).length], [5, 5, 2])
  assert.deepEqual([p1.total, p1.pages, p3.pages], [12, 3, 3])
  assert.deepEqual([...ids(p1), ...ids(p2), ...ids(p3)], rows.map((r) => r.id))
})

test('a page past the end shows the last page, never an empty one', () => {
  const r = run({ page: '99', limit: '5' })
  assert.equal(r.page, 3)
  assert.equal(r.items.length, 2)
})

test('rank is the place in the whole job, not in the filtered list', () => {
  const r = run({ status: 'rejected' })
  assert.deepEqual(r.items.map((c) => c.rank), [2])
  const r2 = run({ minScore: '60', maxScore: '78', limit: '2' })
  assert.deepEqual(r2.items.map((c) => c.rank), [4, 5])
  assert.equal(r2.total, 4) // scores 78, 72, 66 and 60 are ranks 4 to 7
})

test('status tabs filter, and counts are over the whole job', () => {
  assert.deepEqual(ids(run({ status: 'shortlisted' })), ['id1'])
  assert.equal(run({ status: 'pending' }).total, 9)
  assert.deepEqual(statusCounts(rows), { all: 12, shortlisted: 1, under_review: 1, rejected: 1 })
})

test('score, skill and education filters', () => {
  assert.deepEqual(ids(run({ minScore: '85' })), ['id1', 'id2']) // 96 and 90
  assert.deepEqual(ids(run({ minScore: '84' })), ['id1', 'id2', 'id3']) // the bound is inclusive
  assert.deepEqual(ids(run({ maxScore: '40' })).slice(-1), ['id12'])
  assert.equal(run({ skill: 'Python' }).total, 8)
  assert.equal(run({ skill: 'Nonexistent' }).total, 0)
  assert.equal(run({ minEdu: 'master' }).total, 4)
  assert.equal(run({ minEdu: 'bachelor' }).total, 9) // bachelor or higher
})

test('an experience bound excludes a candidate with no experience found', () => {
  assert.equal(run({ minYears: '0' }).total, 11) // the one with null years is out
  assert.equal(run({}).total, 12)
  assert.deepEqual(ids(run({ minYears: '9' })), ['id10', 'id11'])
  assert.deepEqual(ids(run({ maxYears: '1' })), ['id1', 'id2'])
})

test('search matches the name, the file name or a skill, ignoring case', () => {
  assert.deepEqual(ids(run({ q: 'person l' })), ['id1'])
  assert.deepEqual(ids(run({ q: 'FILE7' })), ['id7'])
  assert.equal(run({ q: 'docker' }).total, 6)
  assert.equal(run({ q: 'zzz' }).total, 0)
})

test('sorting: score both ways, name, and most skills matched', () => {
  assert.deepEqual(ids(run({ sort: 'score-asc', limit: '3' })), ['id12', 'id11', 'id10'])
  assert.deepEqual(ids(run({ sort: 'name', limit: '2' })), ['id12', 'id11']) // Person A, Person B
  const bySkills = ids(run({ sort: 'skills' }))
  assert.deepEqual(bySkills.slice(0, 4), ['id1', 'id2', 'id3', 'id4']) // three matched, then two matched in rank order
  assert.deepEqual(bySkills.slice(-1), ['id12'])
})

test('filters combine with paging', () => {
  const r = run({ minScore: '40', skill: 'Python', sort: 'score-asc', page: '2', limit: '2' })
  assert.equal(r.total, 8) // ranks 1 to 8 match Python and all score 54 or more
  assert.deepEqual(r.items.map((c) => c.rank), [6, 5]) // lowest score first: 8, 7 on page 1, then 6, 5
  assert.ok(r.items.every((c) => c.matched.includes('Python') && c.overall >= 40))
})

test('ids returns only those candidates, with their whole-job rank', () => {
  const r = run({ ids: 'id9,id2,missing' })
  assert.deepEqual(ids(r), ['id2', 'id9'])
  assert.deepEqual(r.items.map((c) => c.rank), [2, 9])
})

test('a blind job searches and sorts by the masked name, so real names cannot leak', () => {
  const masked = rows.map((r) => ({ ...r, name: `Candidate #${r.rank}`, fileName: '' }))
  const search = (q) => applyQuery(masked, parseQuery({ q }).value).items.map((c) => c.id)
  assert.deepEqual(search('candidate #4'), ['id4'])
  assert.deepEqual(search('Person'), []) // the real name is not in the rows at all
  const byName = applyQuery(masked, parseQuery({ sort: 'name', limit: '3' }).value).items.map((c) => c.id)
  assert.deepEqual(byName, ['id1', 'id10', 'id11']) // "Candidate #1", "#10", "#11": text order, no real-name order
})

test('bad input is refused with a message', () => {
  const bad = (q, pattern) => assert.match(parseQuery(q).error ?? '', pattern, JSON.stringify(q))
  bad({ page: '0' }, /page/)
  bad({ page: '1.5' }, /whole numbers/)
  bad({ page: 'abc' }, /page/)
  bad({ limit: '0' }, /limit/)
  bad({ limit: String(MAX_LIMIT + 1) }, /limit/)
  bad({ sort: 'rank' }, /sort/)
  bad({ status: 'hired' }, /status/)
  bad({ minEdu: 'none' }, /minEdu/)
  bad({ minEdu: 'constructor' }, /minEdu/)
  bad({ minEdu: 'wizard' }, /minEdu/)
  bad({ minScore: '-1' }, /minScore/)
  bad({ maxScore: '101' }, /maxScore/)
  bad({ minScore: '90', maxScore: '10' }, /minScore cannot/)
  bad({ minYears: '5', maxYears: '1' }, /minYears cannot/)
  bad({ q: ['a', 'b'] }, /q must be/)
  bad({ q: 'x'.repeat(101) }, /q must be/)
  bad({ ids: Array.from({ length: 501 }, (_, i) => `a${i}`).join(',') }, /ids/)
})

test('empty values are ignored and the defaults apply', () => {
  const { value } = parseQuery({ page: '', limit: '', sort: '', status: '', q: '   ', skill: '', minScore: '' })
  assert.deepEqual(value, { sort: 'score-desc', status: 'all', page: undefined, limit: undefined, minScore: undefined, maxScore: undefined, minYears: undefined, maxYears: undefined })
})
