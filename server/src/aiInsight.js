// The AI explanation ("why did this candidate score this way") and the interview questions. This file holds everything that does not
// need a model: the facts handed to the model, the rule that decides the fit label, the plain-text fallbacks, the instructions
// for the model, and the checks that reject an answer that strays from the facts. The model call itself is in llm.js.
//
// Nothing here ever sees a name, an email, a phone number, a school or an employer: facts are built from scores and counts only.
import crypto from 'node:crypto'
import skillNames from './skillNames.json' with { type: 'json' }

export const FIT_LABELS = ['Strong fit', 'Possible fit', 'Weak fit']
export const QUESTION_CATEGORIES = ['Check the claims', 'Experience', 'Close a gap', 'Go deeper', 'Education', 'Looking ahead']

const EDU_LABEL = { diploma: 'a diploma', bachelor: "a bachelor's degree", master: "a master's degree", phd: 'a PhD' }
const round1 = (n) => Math.round(n * 10) / 10
const num = (n) => String(round1(n))
const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`)

// ---------------------------------------------------------------------------------------------------------------- the facts
export function buildFacts({ job, resume, score }) {
  const required = Array.from(job.requiredSkills ?? [])
  const matched = Array.from(score.matchedSkills ?? [])
  const missing = Array.from(score.missingSkills ?? [])
  const years = resume.totalExperienceYears == null ? null : round1(resume.totalExperienceYears)
  const minYears = job.minExperienceYears || 0
  const minEdu = job.minEducationLevel && job.minEducationLevel !== 'none' ? job.minEducationLevel : null
  const facts = {
    job: { title: job.title, requiredSkills: required, minExperienceYears: minYears, minEducation: minEdu },
    scores: {
      overall: score.overallScore,
      skills: score.skillScore ?? null,
      experience: score.experienceScore ?? null,
      education: score.educationScore ?? null,
      text: score.textScore ?? null,
      keywords: score.lexicalScore ?? null,
      meaning: score.semanticScore ?? null,
    },
    skills: { matched, missing, requiredCount: required.length },
    experience: { years, minYears, shortfall: years !== null && years < minYears ? round1(minYears - years) : null },
    education: { highest: resume.highestEducation ?? null, minimum: minEdu },
    flags: [],
  }
  facts.flags = flagsFor(facts)
  facts.fit = fitLabel(facts)
  return facts
}

// Patterns a recruiter should look at twice. Each is a plain rule over the numbers above.
export function flagsFor(f) {
  const flags = []
  const { scores, skills, experience } = f
  const share = skills.requiredCount ? skills.matched.length / skills.requiredCount : null
  if (scores.keywords !== null && scores.keywords >= 90 && (scores.experience ?? 100) < 80) flags.push('copies_job_description')
  if (share !== null && share >= 0.8 && experience.minYears > 0 && (experience.years ?? 0) < 0.6 * experience.minYears) flags.push('few_years_for_skills')
  if (experience.minYears > 0 && experience.years === null) flags.push('no_experience_found')
  return flags
}

// The label is decided by rules, not by the model, so the same candidate always gets the same one.
export function fitLabel(f) {
  const { scores, skills } = f
  const share = skills.requiredCount ? skills.matched.length / skills.requiredCount : 1
  if (scores.overall < 55 || share < 0.4) return 'Weak fit'
  const experienceOk = scores.experience === null || scores.experience >= 85
  const educationOk = scores.education === null || scores.education >= 100
  if (scores.overall >= 80 && f.flags.length === 0 && experienceOk && educationOk) return 'Strong fit'
  return 'Possible fit'
}

export const factsHash = (f) => crypto.createHash('sha256').update(JSON.stringify(f)).digest('hex').slice(0, 16)

const FLAG_NOTE = {
  copies_job_description: (f) => `The résumé wording is almost identical to the job description (keyword match ${f.scores.keywords} out of 100) while experience is below what the job asks, so it may be copied rather than based on real work.`,
  few_years_for_skills: (f) => `It lists most of the required skills but only ${f.experience.years ?? 0} years of experience stand behind them.`,
  no_experience_found: () => 'No dated work experience was found in the résumé.',
}

// ---------------------------------------------------------------------------------------------------------------- fallback text
function educationLine(f) {
  const { highest, minimum } = f.education
  if (!minimum) return null
  if (f.scores.education === 100) return `${EDU_LABEL[highest] ?? 'a degree'} meets the ${EDU_LABEL[minimum]} the job asks for`
  return `${highest ? EDU_LABEL[highest] : 'no degree found'}, below ${EDU_LABEL[minimum]} the job asks for`
}

export function templateExplanation(f) {
  const { scores, skills } = f
  // The fit label is shown beside the summary, so the summary itself does not repeat it.
  const lead = { 'Strong fit': 'It meets the job’s requirements on every part.', 'Possible fit': 'It is promising, with points worth checking.', 'Weak fit': 'It falls well short of what the job asks for.' }[f.fit]
  const summary = `It scores ${scores.overall} out of 100. ${lead}`

  const strengths = []
  const share = skills.requiredCount ? skills.matched.length / skills.requiredCount : null
  if (share !== null && share >= 0.7) strengths.push(`Covers ${skills.matched.length} of ${skills.requiredCount} required skills${skills.matched.length ? ` (${list(skills.matched.slice(0, 4))}${skills.matched.length > 4 ? ' and others' : ''})` : ''}.`)
  if (f.experience.minYears && f.experience.years !== null && f.experience.years >= f.experience.minYears) strengths.push(`Experience meets the requirement: ${num(f.experience.years)} years against the ${f.experience.minYears}+ the job asks for.`)
  if (f.education.minimum && scores.education === 100) strengths.push(`Education meets the requirement.`)
  if (scores.text !== null && scores.text >= 70) strengths.push(`The résumé wording matches the job description closely (text match ${scores.text} out of 100).`)

  const concerns = []
  if (skills.missing.length) concerns.push(`Missing ${skills.missing.length} required skill${skills.missing.length === 1 ? '' : 's'}: ${list(skills.missing.slice(0, 4))}${skills.missing.length > 4 ? ' and others' : ''}.`)
  const { years, minYears, shortfall } = f.experience
  if (minYears && years === null) concerns.push(`No work experience was found, and the job asks for ${minYears}+ years.`)
  else if (minYears && years < minYears) concerns.push(`Experience falls short: ${num(years)} years, ${num(shortfall)} short of the ${minYears}+ the job asks for.`)
  const edu = educationLine(f)
  if (edu && scores.education !== 100) concerns.push(`Education falls short: ${edu}.`)
  for (const flag of f.flags) concerns.push(FLAG_NOTE[flag](f))

  return { fit: f.fit, summary, strengths: strengths.slice(0, 3), concerns: concerns.slice(0, 4) }
}

// ---------------------------------------------------------------------------------------------------------------- interview questions (rule-based)
const SKILL_QUESTION = {
  SQL: 'Can you describe a difficult SQL query you wrote: which tables it joined, how you checked the result was right, and how you made it fast?',
  Python: 'Can you describe a piece of analysis or automation you wrote in Python: what problem it solved and how you tested it?',
  Pandas: 'Tell me about a messy dataset you cleaned with Pandas: what was wrong with it and how did you fix it?',
  'Power BI': 'Can you walk me through a Power BI report you built: who used it, and what decision did it change?',
  Tableau: 'Can you walk me through a Tableau dashboard you built: who used it, and what decision did it change?',
  Excel: 'What is the most complex Excel workbook you built or maintained, and what did you do to keep it correct?',
  'A/B Testing': 'Can you describe an A/B test you designed or analysed: how you chose the sample size, and what you decided from the result?',
  Statistics: 'Which statistical method have you used in real work, why was it the right choice, and how did you explain it to non-specialists?',
  ETL: 'Can you describe a data pipeline you built or maintained: how data moved, and how you found out when it broke?',
  'Data Visualization': 'Can you tell me about a chart you made that changed someone’s mind: what was the point, and what did you leave out?',
  Docker: 'How have you used Docker in a real project, and what went wrong the first time?',
  AWS: 'Which AWS services have you used in a real project, and how did you control cost and access?',
  Kubernetes: 'Can you describe a deployment you ran on Kubernetes and a problem you had to debug?',
  Java: 'Can you describe a Java service you owned: how it was structured and how you tested it?',
  'Spring Boot': 'Can you describe a Spring Boot service you built: how you handled configuration, errors and testing?',
  Kafka: 'How did you use Kafka: what were the messages, and how did you deal with failures or duplicates?',
  Redis: 'What did you use Redis for, and how did you decide what to cache and for how long?',
  PostgreSQL: 'Can you describe a performance problem you solved in PostgreSQL?',
  React: 'Can you describe a React feature you built: how you structured the state and how you tested it?',
  'Machine Learning': 'Can you describe a machine learning model you took from idea to use: how you measured it and what you did when it was not good enough?',
  NLP: 'Can you describe an NLP problem you worked on: the data, the approach, and how you judged the result?',
}

const gapQuestion = (skill) => `The job uses ${skill}, which is not on your résumé. What experience do you have with it, or with something similar?`
const depthQuestion = (skill) => SKILL_QUESTION[skill] ?? `You list ${skill}. Can you describe one piece of work where you used it: your role, what you decided, and what you would do differently now?`

export function buildQuestionSeeds(f) {
  const items = []
  const add = (category, text) => items.push({ category, text })

  if (f.flags.includes('copies_job_description')) {
    add('Check the claims', 'Parts of your résumé read very close to the job description. Can you pick one project and tell me about it in your own words: the problem, what you did yourself, and the result?')
  }
  if (f.flags.includes('few_years_for_skills')) {
    const shown = f.skills.matched.slice(0, 3)
    add('Check the claims', `You list ${list(shown)}. Which of these have you used most in real work, and can you give me one concrete example?`)
  }
  if (f.experience.minYears && (f.experience.years === null || f.experience.years < f.experience.minYears)) {
    add('Experience', f.experience.years === null
      ? `The job asks for ${f.experience.minYears}+ years of experience and I could not find dated work on your résumé. Can you walk me through your relevant work history?`
      : `The job asks for ${f.experience.minYears}+ years and your résumé shows about ${num(f.experience.years)}. Which piece of work best shows you can handle this level?`)
  }
  for (const skill of f.skills.missing.slice(0, 3)) add('Close a gap', gapQuestion(skill))
  for (const skill of [...f.skills.matched].sort((a, b) => Number(b in SKILL_QUESTION) - Number(a in SKILL_QUESTION)).slice(0, 2)) add('Go deeper', depthQuestion(skill))
  if (f.education.minimum && f.scores.education !== null && f.scores.education < 100) {
    add('Education', `The job asks for ${EDU_LABEL[f.education.minimum]}. How has your learning or work experience prepared you for this role?`)
  }
  if (items.length < 4) add('Go deeper', 'Tell me about a project you are proud of: what did you own, and what would you do differently now?')
  add('Looking ahead', 'What would you want to have achieved in your first three months in this role?')
  return items.slice(0, 8)
}

// ---------------------------------------------------------------------------------------------------------------- instructions for the model
export const EXPLANATION_SCHEMA = {
  type: 'object',
  properties: { summary: { type: 'string' } },
  required: ['summary'],
}

export const QUESTIONS_SCHEMA = {
  type: 'object',
  properties: { questions: { type: 'array', items: { type: 'object', properties: { category: { type: 'string' }, text: { type: 'string' } }, required: ['category', 'text'] } } },
  required: ['questions'],
}

const RULES =
  'Use ONLY the facts in the JSON. Never add skills, numbers, employers, schools or personal details that are not in it. ' +
  'Never mention gender, age, nationality, health, family or appearance. Do not tell the recruiter to hire or reject anyone. When you write a number, copy it exactly from the facts.'

// Short phrases for what went well and what did not, written by rules so they are always right. They are the raw material for
// the model's summary: phrases join into a sentence far better than whole sentences do.
export function summaryPoints(f) {
  const { scores, skills, experience } = f
  const share = skills.requiredCount ? skills.matched.length / skills.requiredCount : null
  const positives = []
  const negatives = []
  if (share !== null && share >= 0.7) positives.push(`covers ${skills.matched.length} of ${skills.requiredCount} required skills`)
  if (experience.minYears && experience.years !== null && experience.years >= experience.minYears) positives.push(`has ${num(experience.years)} years of experience, enough for the ${experience.minYears}+ asked for`)
  if (f.education.minimum && scores.education === 100) positives.push('meets the education requirement')
  if (scores.text !== null && scores.text >= 70) positives.push('its wording matches the job description closely')
  if (skills.missing.length) negatives.push(`is missing ${skills.missing.length} required skill${skills.missing.length === 1 ? '' : 's'}`)
  if (experience.minYears && experience.years === null) negatives.push('has no work experience on the résumé')
  else if (experience.minYears && experience.years < experience.minYears) negatives.push(`is ${num(experience.shortfall)} years short of the ${experience.minYears}+ years of experience asked for`)
  if (f.education.minimum && scores.education !== null && scores.education < 100) negatives.push('is below the education requirement')
  if (f.flags.includes('copies_job_description')) negatives.push('its wording is almost identical to the job description, so it may be copied')
  if (f.flags.includes('few_years_for_skills')) negatives.push('lists most skills but has little experience behind them')
  return { positives, negatives }
}

// The strengths and concerns shown under the summary are written by rules (templateExplanation). The model only joins the short
// phrases above into an opening sentence, which is the one part that benefits from natural wording.
export function explanationPrompt(f, stricter = false) {
  const tone = { 'Strong fit': 'confident', 'Possible fit': 'balanced', 'Weak fit': 'cautious' }[f.fit]
  return {
    system:
      `You write the opening sentence of a résumé screening explanation for a recruiter, in plain, neutral English. ${RULES} ` +
      `Join the given phrases into one or two short sentences (under 40 words) in a ${tone} tone. ` +
      'Phrases under "positives" are good news; phrases under "negatives" are bad news. Put the positives first, then the negatives after the word "but". If there are no negatives, mention none; if there are no positives, mention none. ' +
      'Never turn good news into bad news or the other way round. Write about "the candidate" or start with a verb; do not copy a phrase word for word if it reads awkwardly. ' +
      'Do not use the words "strong fit", "possible fit" or "weak fit". ' +
      'Example: positives ["covers 9 of 10 required skills", "meets the education requirement"], negatives ["is 0.5 years short of the 3+ years of experience asked for"] gives {"summary": "Covers 9 of 10 required skills and meets the education requirement, but is 0.5 years short of the 3+ years of experience asked for."} ' +
      'Reply as JSON: {"summary": "..."}.' +
      (stricter ? ' Your previous answer broke these rules. Use fewer words and stay close to the phrases.' : ''),
    user: JSON.stringify({ scoreOutOf100: f.scores.overall, ...summaryPoints(f) }),
  }
}

export function questionsPrompt(f, seeds, stricter = false) {
  return {
    system:
      `You write interview questions for a recruiter. ${RULES} ` +
      'Rewrite each seed question so it sounds natural and fits this candidate. Keep the same order, one question per seed, and keep each seed’s category and topic. ' +
      'Each question is under 40 words and ends with a question mark. Reply as JSON: questions, a list of {category, text}.' +
      (stricter ? ' Your previous answer broke these rules. Stay closer to the seed wording.' : ''),
    user: JSON.stringify({ facts: f, seeds }),
  }
}

// ---------------------------------------------------------------------------------------------------------------- checks on what the model wrote
const PROTECTED = /\b(he|she|his|her|hers|him|male|female|man|woman|men|women|gender|age|aged|young|younger|old|older|married|marital|pregnan\w*|nationality|religio\w*|race|racial|caste|disabilit\w*|ethnic\w*)\b/i

// Every term the skill list knows (name or alias, at least 3 letters) -> its canonical name, lower case.
const TERMS = new Map()
for (const [canonical, aliases] of Object.entries(skillNames)) {
  for (const term of [canonical, ...aliases]) if (term.length >= 3) TERMS.set(term.toLowerCase(), canonical.toLowerCase())
}
// Longest names first, so "A/B testing" is taken whole and is not also read as the skill "Testing".
const TERM_PATTERNS = [...TERMS.keys()]
  .sort((a, b) => b.length - a.length)
  .map((t) => [t, new RegExp(`(?<![a-z0-9+#/.-])${t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}(?![a-z0-9+#])`, 'gi')])

function allowedNumbers(f) {
  const out = new Set(['100', '0'])
  const add = (v) => v !== null && v !== undefined && Number.isFinite(Number(v)) && out.add(String(round1(Number(v))))
  Object.values(f.scores).forEach(add)
  add(f.skills.matched.length)
  add(f.skills.missing.length)
  add(f.skills.requiredCount)
  add(f.experience.years)
  add(f.experience.minYears)
  add(f.experience.shortfall)
  return out
}

function allowedSkills(f) {
  const out = new Set()
  for (const s of [...f.skills.matched, ...f.skills.missing, ...f.job.requiredSkills]) out.add(TERMS.get(s.toLowerCase()) ?? s.toLowerCase())
  return out
}

// Returns the first reason the text is not acceptable, or null.
export function textProblem(text, f) {
  if (PROTECTED.test(text)) return 'mentions a personal attribute'
  const allowed = allowedNumbers(f)
  for (const n of text.match(/\d+(?:\.\d+)?/g) ?? []) if (!allowed.has(String(round1(Number(n))))) return `number ${n} is not in the facts`
  const skills = allowedSkills(f)
  let rest = text
  for (const [term, re] of TERM_PATTERNS) {
    let found = false
    rest = rest.replace(re, () => {
      found = true
      return ' '
    })
    if (found && !skills.has(TERMS.get(term))) return `skill "${term}" is not in the facts`
  }
  return null
}

const isString = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max

// A summary that argues against the verdict is rejected: "strong" or "excellent" for a weak fit, "weak" or "lacks" for a strong one.
const GLOWING = /\b(strong|excellent|ideal|perfect|outstanding|exceptional|impressive)\b/i
const CRITICAL = /\b(weak|poor|lacks?|unsuitable|inadequate|insufficient|unqualified)\b/i

// A clause that says the opposite of what the numbers say ("insufficient experience" when the years meet the minimum, "lacks skills"
// when none are missing, "meets the degree requirement" when it does not). Checked clause by clause so "has 4.4 years but lacks 9
// skills" is not mistaken for a claim about experience.
const NEG = /\b(lack\w*|short|shortfall|below|insufficient|not enough|inadequate|limited|little|too few|missing|without|fall\w* short|does not meet|doesn't meet|not meet)\b/i
const POS = /\b(meets?|exceed\w*|above|more than|satisf\w*|sufficient|enough|ample|extensive|solid|strong|full|all|every|complete|comprehensive)\b/i

export function contradiction(text, f) {
  const { skills, experience, scores } = f
  const meetsExperience = experience.minYears > 0 && experience.years !== null && experience.years >= experience.minYears
  const shortExperience = experience.minYears > 0 && (experience.years === null || experience.years < experience.minYears)
  const share = skills.requiredCount ? skills.matched.length / skills.requiredCount : 1
  // "Meets all required skills ... but is missing 1" is wrong: it claims full coverage while skills are missing.
  if (skills.missing.length > 0 && /\b(?:all|every|each)\s+(?:of\s+)?(?:the\s+)?(?:required\s+)?(?:skills?|requirements?)\b|\ball\s+(?:the\s+)?required\b/i.test(text)) return 'claims every skill is covered, but some are missing'
  // "lacks 2 years" when the real gap is 0.6: the number is in the facts (it is the minimum), but it is not the gap.
  for (const m of text.matchAll(/\b(?:lacks?|short(?:\s+by|\s+of)?|missing|under|below)\s+(?:about\s+|roughly\s+)?(\d+(?:\.\d+)?)\s+years?\b/gi)) {
    if (shortExperience && experience.shortfall !== null && round1(Number(m[1])) !== experience.shortfall) return `says experience is ${m[1]} years short, but the gap is ${experience.shortfall}`
  }
  for (const clause of text.split(/[.;,]|\bbut\b|\band\b|\bwhile\b|\bthough\b|\bwhereas\b/i)) {
    if (/\b(experience|years?)\b/i.test(clause)) {
      if (meetsExperience && NEG.test(clause)) return 'says experience is short, but it meets the minimum'
      if (shortExperience && POS.test(clause) && !NEG.test(clause)) return 'praises experience that is below the minimum'
    }
    if (/\bskills?\b/i.test(clause)) {
      if (skills.missing.length === 0 && NEG.test(clause)) return 'says skills are missing, but none are'
      if (share < 0.5 && POS.test(clause) && !NEG.test(clause)) return 'praises skills coverage that is low'
    }
    if (/\b(education|degree)\b/i.test(clause) && scores.education !== null) {
      if (scores.education === 100 && NEG.test(clause)) return 'says education falls short, but it meets the requirement'
      if (scores.education < 100 && POS.test(clause) && !NEG.test(clause)) return 'praises education that is below the requirement'
    }
  }
  return null
}

export function validateExplanation(out, f) {
  if (!out || typeof out !== 'object') return 'not an object'
  if (!isString(out.summary, 360)) return 'summary missing or too long'
  const text = out.summary
  if (text.trim().split(/\s+/).length > 70) return 'summary too long'
  if (/^\W*(strong|possible|weak) fit\b/i.test(text)) return 'starts with the fit label, which is shown beside it'
  // A capitalised statement opener in the middle of a sentence means the model pasted fragments together.
  if (/[a-z,]\s+(Missing|Education|Experience|Covers|Meets|Has|Is)\b/.test(text)) return 'pastes statement fragments together'
  const labels = text.match(/\b(strong|possible|weak) fit\b/gi) ?? []
  if (labels.some((l) => l.toLowerCase() !== f.fit.toLowerCase())) return 'states a different fit label'
  const plain = text.replace(/\b(strong|possible|weak) fit\b/gi, ' ')
  if (f.fit === 'Weak fit' && GLOWING.test(plain)) return 'sounds more positive than the verdict'
  if (f.fit === 'Strong fit' && CRITICAL.test(plain)) return 'sounds more negative than the verdict'
  return contradiction(plain, f) ?? textProblem(text, f)
}

export function validateQuestions(out, f) {
  const items = out?.questions
  if (!Array.isArray(items) || items.length < 4 || items.length > 8) return 'wrong number of questions'
  const seen = new Set()
  for (const q of items) {
    if (!q || !QUESTION_CATEGORIES.includes(q.category)) return 'unknown category'
    if (!isString(q.text, 300) || !q.text.trim().endsWith('?')) return 'a question is empty, too long or has no question mark'
    if (seen.has(q.text.trim().toLowerCase())) return 'repeated question'
    seen.add(q.text.trim().toLowerCase())
  }
  return textProblem(items.map((q) => q.text).join(' '), f)
}
