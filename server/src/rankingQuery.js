// Server-side filtering, sorting and paging of a job's ranking (FR5). Pure functions: the route builds one row per candidate, with the
// rank over the whole job already set, and this module narrows it to the page asked for.
//
// Rules the page used to apply in the browser, now applied here:
//   - a status tab, a required skill, a score range, an experience range, a minimum education, and a text search;
//   - a candidate with no experience found is excluded by any experience bound, so the filter never hides that gap;
//   - in a blind job the search and the name sort use the masked name ("Candidate #3"), never the real one, so neither can leak it.
// The rank stays the position in the whole job (not in the filtered list), exactly as before.

export const LEVEL_RANK = { none: 0, diploma: 1, bachelor: 2, master: 3, phd: 4 }
export const SORTS = ['score-desc', 'score-asc', 'name', 'skills']
export const STATUS_FILTERS = ['all', 'pending', 'shortlisted', 'under_review', 'rejected']
export const MAX_LIMIT = 100

const text = (v, max) => (typeof v === 'string' && v.trim().length <= max ? v.trim() : null)

// Reads the query string. { value } on success; { error } with a message that is safe to show. With no `limit` there is no paging:
// every matching candidate comes back, which is what the other pages (compare, candidate detail, exports) rely on.
export function parseQuery(q = {}) {
  const num = (name, min, max) => {
    if (q[name] === undefined || q[name] === '') return { value: undefined }
    const n = Number(q[name])
    if (!Number.isFinite(n) || n < min || n > max) return { error: `${name} must be a number from ${min} to ${max}.` }
    return { value: n }
  }
  const out = {}
  for (const [name, min, max] of [['page', 1, 1_000_000], ['limit', 1, MAX_LIMIT], ['minScore', 0, 100], ['maxScore', 0, 100], ['minYears', 0, 80], ['maxYears', 0, 80]]) {
    const r = num(name, min, max)
    if (r.error) return r
    out[name] = r.value
  }
  if ((out.page !== undefined && !Number.isInteger(out.page)) || (out.limit !== undefined && !Number.isInteger(out.limit))) return { error: 'page and limit must be whole numbers.' }

  out.sort = q.sort === undefined || q.sort === '' ? 'score-desc' : q.sort
  if (!SORTS.includes(out.sort)) return { error: `sort must be one of ${SORTS.join(', ')}.` }
  out.status = q.status === undefined || q.status === '' ? 'all' : q.status
  if (!STATUS_FILTERS.includes(out.status)) return { error: `status must be one of ${STATUS_FILTERS.join(', ')}.` }
  if (q.minEdu !== undefined && q.minEdu !== '') {
    if (typeof q.minEdu !== 'string' || !Object.hasOwn(LEVEL_RANK, q.minEdu) || q.minEdu === 'none') return { error: 'minEdu must be diploma, bachelor, master or phd.' }
    out.minEdu = q.minEdu
  }
  for (const [name, max] of [['q', 100], ['skill', 100]]) {
    if (q[name] === undefined || q[name] === '') continue
    const t = text(q[name], max)
    if (t === null) return { error: `${name} must be text of at most ${max} characters.` }
    if (t) out[name] = t
  }
  if (q.ids !== undefined && q.ids !== '') {
    const ids = String(q.ids).split(',').filter(Boolean)
    if (ids.length > 500) return { error: 'ids can name at most 500 candidates.' }
    out.ids = ids
  }
  if (out.minScore !== undefined && out.maxScore !== undefined && out.minScore > out.maxScore) return { error: 'minScore cannot be above maxScore.' }
  if (out.minYears !== undefined && out.maxYears !== undefined && out.minYears > out.maxYears) return { error: 'minYears cannot be above maxYears.' }
  return { value: out }
}

// How many candidates sit under each status tab. Counted over the whole job, not the filtered list, as the tabs always did.
export function statusCounts(rows) {
  const counts = { all: rows.length, shortlisted: 0, under_review: 0, rejected: 0 }
  for (const r of rows) if (Object.hasOwn(counts, r.status)) counts[r.status] += 1
  return counts
}

// rows: [{ id, rank, name, fileName, skills[], matched[], status, overall, years|null, education|null }], best first.
export function applyQuery(rows, query) {
  const q = query.q?.toLowerCase()
  const ids = query.ids ? new Set(query.ids) : null
  const boundedYears = query.minYears !== undefined || query.maxYears !== undefined

  let list = rows.filter((c) => {
    if (ids && !ids.has(c.id)) return false
    if (query.status !== 'all' && c.status !== query.status) return false
    if (query.skill && !c.matched.includes(query.skill)) return false
    if (query.minScore !== undefined && c.overall < query.minScore) return false
    if (query.maxScore !== undefined && c.overall > query.maxScore) return false
    if (boundedYears && c.years === null) return false
    if (query.minYears !== undefined && (c.years ?? 0) < query.minYears) return false
    if (query.maxYears !== undefined && (c.years ?? 0) > query.maxYears) return false
    if (query.minEdu && !(c.education !== null && (Object.hasOwn(LEVEL_RANK, c.education) ? LEVEL_RANK[c.education] : 0) >= LEVEL_RANK[query.minEdu])) return false
    if (q && ![c.name, c.fileName, ...c.skills].join(' ').toLowerCase().includes(q)) return false
    return true
  })

  if (query.sort === 'score-asc') list = [...list].sort((a, b) => b.rank - a.rank)
  else if (query.sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name) || a.rank - b.rank)
  else if (query.sort === 'skills') list = [...list].sort((a, b) => b.matched.length - a.matched.length || a.rank - b.rank)
  // 'score-desc' is the order the rows already come in.

  const total = list.length
  if (query.limit === undefined) return { items: list, total, page: 1, pages: 1, limit: total }
  const pages = Math.max(1, Math.ceil(total / query.limit))
  const page = Math.min(query.page ?? 1, pages) // a page past the end shows the last one, never an empty screen
  return { items: list.slice((page - 1) * query.limit, page * query.limit), total, page, pages, limit: query.limit }
}
