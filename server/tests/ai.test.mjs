// The AI explanation and interview questions: everything that does not need a model. Pure functions, no database, no network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { QUESTION_CATEGORIES, buildFacts, buildQuestionSeeds, factsHash, fitLabel, templateExplanation, validateExplanation, validateQuestions } from '../src/aiInsight.js'

const SKILLS = ['SQL', 'Python', 'Pandas', 'Data Visualization', 'Power BI', 'Tableau', 'Excel', 'A/B Testing', 'Statistics', 'ETL', 'Agile']
const job = { title: 'Data Analyst', requiredSkills: SKILLS, minExperienceYears: 2, minEducationLevel: 'bachelor' }
// The resume carries identity fields on purpose: none of them may reach the facts.
const resume = (over = {}) => ({ candidateName: 'Ananya Deshmukh', contact: { email: 'ananya@example.com', phone: '+91 98230 41756' }, institutions: ['Indian Institute of Technology Indore'], totalExperienceYears: 6.4, highestEducation: 'bachelor', ...over })
const score = (over = {}) => ({ overallScore: 96, skillScore: 100, experienceScore: 100, educationScore: 100, textScore: 82, lexicalScore: 54, semanticScore: 100, matchedSkills: SKILLS, missingSkills: [], ...over })

const strong = () => buildFacts({ job, resume: resume(), score: score() })
const copied = () =>
  buildFacts({ job, resume: resume({ totalExperienceYears: 1.4 }), score: score({ overallScore: 92, experienceScore: 70, textScore: 99, lexicalScore: 100, semanticScore: 98 }) })
const weak = () =>
  buildFacts({
    job,
    resume: resume({ totalExperienceYears: 4.4 }),
    score: score({ overallScore: 50, skillScore: 18, textScore: 14, lexicalScore: 14, semanticScore: 13, matchedSkills: ['Python', 'Excel'], missingSkills: SKILLS.filter((s) => s !== 'Python' && s !== 'Excel') }),
  })

test('facts never contain a name, contact detail, school or employer', () => {
  const text = JSON.stringify(strong())
  for (const secret of ['Ananya', 'Deshmukh', 'example.com', '98230', 'Indian Institute']) assert.ok(!text.includes(secret), secret)
})

test('the fit label follows the rules', () => {
  assert.equal(strong().fit, 'Strong fit')
  assert.equal(copied().fit, 'Possible fit') // high score, but experience is short and the wording is copied
  assert.equal(weak().fit, 'Weak fit')
})

test('the fit label never depends on anything but the numbers', () => {
  assert.equal(fitLabel(strong()), strong().fit)
  const lowScore = buildFacts({ job, resume: resume(), score: score({ overallScore: 54 }) })
  assert.equal(lowScore.fit, 'Weak fit')
  const fewSkills = buildFacts({ job, resume: resume(), score: score({ overallScore: 90, matchedSkills: ['SQL', 'Python', 'Excel'], missingSkills: SKILLS.slice(3) }) })
  assert.equal(fewSkills.fit, 'Weak fit') // under 40% of the required skills
})

test('flags are raised for copied wording, thin experience and missing experience', () => {
  assert.deepEqual(strong().flags, [])
  assert.ok(copied().flags.includes('copies_job_description'))
  const stuffed = buildFacts({ job, resume: resume({ totalExperienceYears: 0.5 }), score: score({ overallScore: 76, experienceScore: 25, lexicalScore: 43, semanticScore: 92 }) })
  assert.ok(stuffed.flags.includes('few_years_for_skills'))
  const none = buildFacts({ job, resume: resume({ totalExperienceYears: null }), score: score({ experienceScore: 0 }) })
  assert.ok(none.flags.includes('no_experience_found'))
  assert.equal(none.experience.shortfall, null)
})

test('a job with no minimums leaves those parts out of the facts', () => {
  const f = buildFacts({ job: { ...job, minExperienceYears: 0, minEducationLevel: 'none' }, resume: resume(), score: score({ experienceScore: null, educationScore: null }) })
  assert.equal(f.education.minimum, null)
  assert.equal(f.experience.minYears, 0)
  assert.equal(f.fit, 'Strong fit')
})

test('the fallback explanation carries the label, names the problems, and passes the same checks as a model answer', () => {
  for (const f of [strong(), copied(), weak()]) {
    const t = templateExplanation(f)
    assert.equal(t.fit, f.fit)
    assert.ok(t.summary.startsWith('It scores')) // the label is shown beside the summary, not inside it
    assert.equal(validateExplanation(t, f), null, JSON.stringify(t))
  }
  assert.ok(templateExplanation(copied()).concerns.some((c) => /almost identical|copied/.test(c)))
  assert.ok(templateExplanation(copied()).concerns.some((c) => /short of the 2\+/.test(c)))
  assert.ok(templateExplanation(weak()).concerns[0].startsWith('Missing 9 required skills'))
  assert.equal(templateExplanation(strong()).concerns.length, 0)
})

const good = (f) => ({ summary: `It scores ${f.scores.overall} out of 100 and covers 11 of 11 required skills.` })

test('a faithful answer is accepted', () => {
  assert.equal(validateExplanation(good(strong()), strong()), null)
})

test('an answer is rejected when it breaks the rules', () => {
  const f = strong()
  const bad = (summary) => validateExplanation({ summary }, f)
  assert.match(bad('It scores 99 out of 100.'), /number 99/)
  assert.match(bad('Knows Kubernetes well.'), /kubernetes/)
  assert.match(bad('She has strong skills.'), /personal attribute/)
  assert.match(bad('A young candidate with energy.'), /personal attribute/)
  assert.match(bad('Overall this is a weak fit.'), /different fit label/)
  assert.match(bad('Strong fit with extensive skills.'), /starts with the fit label/)
  assert.match(bad('It lacks the experience the job needs.'), /more negative than the verdict/)
  assert.match(bad(''), /summary/)
  assert.match(bad('word '.repeat(80)), /too long|summary/)
  assert.equal(validateExplanation({}, f), 'summary missing or too long')
  assert.equal(validateExplanation(null, f), 'not an object')
  assert.equal(validateExplanation('text', f), 'not an object')
})

test('a summary that argues against the verdict is rejected, and one that matches it is not', () => {
  assert.match(validateExplanation({ summary: 'An excellent, ideal candidate.' }, weak()), /more positive than the verdict/)
  assert.equal(validateExplanation({ summary: 'It matches only 2 of 11 required skills and scores 50 out of 100.' }, weak()), null)
  assert.equal(validateExplanation({ summary: 'It meets the requirements and scores 96 out of 100.' }, strong()), null)
  assert.equal(validateExplanation({ summary: 'It scores 96 out of 100, so this is a strong fit.' }, strong()), null) // naming its own label later in the sentence is fine
})

test('a claim that contradicts the numbers is rejected', () => {
  const f = weak() // 4.4 years against a 2+ minimum, 9 skills missing, education meets
  const bad = (summary) => validateExplanation({ summary }, f)
  assert.match(bad('Insufficient experience (4.4 years) and missing 9 required skills.'), /experience is short/)
  assert.match(bad('It has 4.4 years but lacks the experience needed.'), /experience is short/)
  assert.match(bad('Its education falls short of the requirement.'), /education falls short/)
  assert.equal(bad('It has 4.4 years of experience but lacks 9 required skills.'), null) // the "lacks" is about skills
  assert.equal(bad('It meets the education requirement but lacks 9 required skills.'), null)
  const s = strong()
  assert.match(validateExplanation({ summary: 'It is missing several skills.' }, s), /skills are missing|negative/)
  const c = copied() // 1.4 years against 2+
  assert.match(validateExplanation({ summary: 'It has extensive experience for the role.' }, c), /praises experience/)
  assert.equal(validateExplanation({ summary: 'It matches all skills but is 0.6 years short of the experience asked for.' }, c), null)
  // "lacks 2 years" uses a number that is in the facts (the minimum) but is not the gap (0.6)
  assert.match(validateExplanation({ summary: 'It meets most skills but lacks 2 years of experience.' }, c), /but the gap is 0\.6/)
  assert.match(validateExplanation({ summary: 'It is short by 1.4 years on experience.' }, c), /but the gap is 0\.6/)
})

test('a claim of full skills coverage is rejected when skills are missing, and accepted when none are', () => {
  const nine = weak() // 2 of 11 skills
  for (const text of ['Meets all required skills but has little experience.', 'Covers every skill and meets the education requirement.', 'It has all the required skills.']) {
    assert.match(validateExplanation({ summary: text }, nine), /every skill is covered|praises skills/, text)
  }
  const partial = buildFacts({ job, resume: resume(), score: score({ overallScore: 92, matchedSkills: SKILLS.slice(0, 10), missingSkills: SKILLS.slice(10) }) })
  assert.match(validateExplanation({ summary: 'Meets all required skills and has sufficient experience, but is missing 1 required skill.' }, partial), /every skill is covered/)
  assert.equal(validateExplanation({ summary: 'Covers 10 of 11 required skills but is missing 1 required skill.' }, partial), null)
  assert.equal(validateExplanation({ summary: 'It has all the required skills and meets the education requirement.' }, strong()), null) // none missing
})

test('a long skill name is taken whole, so "A/B testing" is not also read as "Testing"', () => {
  const f = strong()
  assert.equal(validateExplanation({ summary: 'It shows A/B testing and Power BI skills and scores 96 out of 100.' }, f), null)
  const without = buildFacts({ job: { ...job, requiredSkills: ['SQL', 'Python'] }, resume: resume(), score: score({ matchedSkills: ['SQL', 'Python'], missingSkills: [] }) })
  assert.match(validateExplanation({ summary: 'Has run A/B testing and scores 96 out of 100.' }, without), /a\/b testing/)
})

test('words that only look like skills do not trigger the check', () => {
  const f = strong()
  assert.equal(validateExplanation({ summary: 'Clear, well organised and thorough, with excellent results.' }, f), null)
})

test('interview question seeds cover the situation and pass the same checks', () => {
  for (const f of [strong(), copied(), weak()]) {
    const seeds = buildQuestionSeeds(f)
    assert.ok(seeds.length >= 4 && seeds.length <= 8)
    assert.ok(seeds.every((q) => QUESTION_CATEGORIES.includes(q.category) && q.text.endsWith('?')))
    assert.equal(validateQuestions({ questions: seeds }, f), null, JSON.stringify(seeds))
  }
  const cats = (f) => buildQuestionSeeds(f).map((q) => q.category)
  assert.ok(cats(copied()).includes('Check the claims'))
  assert.ok(cats(copied()).includes('Experience'))
  assert.ok(!cats(strong()).includes('Check the claims'))
  assert.ok(cats(strong()).includes('Go deeper'))
  assert.equal(cats(weak()).filter((c) => c === 'Close a gap').length, 3)
  assert.equal(cats(strong()).at(-1), 'Looking ahead')
})

test('gap questions name the missing skill and depth questions use the skill-specific wording', () => {
  const seeds = buildQuestionSeeds(weak())
  assert.ok(seeds.some((q) => q.category === 'Close a gap' && /SQL/.test(q.text)))
  assert.ok(seeds.some((q) => q.category === 'Go deeper' && /Python/.test(q.text)))
})

test('questions are rejected when they break the rules', () => {
  const f = strong()
  const ok = buildQuestionSeeds(f)
  const bad = (items) => validateQuestions({ questions: items }, f)
  assert.match(bad(ok.slice(0, 2)), /wrong number/)
  assert.match(bad(ok.map((q, i) => (i === 0 ? { ...q, text: 'Tell me about SQL.' } : q))), /question mark/)
  assert.match(bad(ok.map((q, i) => (i === 0 ? { ...q, category: 'Chit chat' } : q))), /unknown category/)
  assert.match(bad(ok.map((q, i) => (i === 0 ? { ...q, text: 'Tell me about your Kubernetes work?' } : q))), /kubernetes/)
  assert.match(bad(ok.map((q, i) => (i === 0 ? { ...q, text: 'How many of your 42 projects used SQL?' } : q))), /number 42/)
  assert.match(bad([ok[0], ok[0], ok[1], ok[2]]), /repeated/)
  assert.match(validateQuestions({}, f), /wrong number/)
})

test('the facts hash is stable and changes when a score changes', () => {
  assert.equal(factsHash(strong()), factsHash(strong()))
  assert.notEqual(factsHash(strong()), factsHash(buildFacts({ job, resume: resume(), score: score({ overallScore: 95 }) })))
})
