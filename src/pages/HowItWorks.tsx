import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, Briefcase, ChevronRight, FileUp, Gauge, History, ListChecks, ScanText, ShieldCheck, TriangleAlert, type LucideIcon } from 'lucide-react'
import Reveal from '../components/Reveal'
import UploadFlow from '../components/how/UploadFlow'
import Architecture from '../components/how/Architecture'
import ScorePlayground from '../components/how/ScorePlayground'
import SbertExplainer from '../components/how/SbertExplainer'

// This page explains the real system. Every number and name below comes from the code (see the file notes next to each list).

const JOURNEY: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Briefcase, title: 'Post a job', body: 'Paste the description, list the required skills, set the minimum experience and education, and choose how much each part of the score counts.' },
  { icon: FileUp, title: 'Upload résumés', body: 'Drop in PDF or Word files, scans included, up to 200 at a time. Progress is shown per file.' },
  { icon: ScanText, title: 'SmartHire reads them', body: 'Each file is opened, scans are read with OCR, and the name, jobs, degrees and skills are pulled out.' },
  { icon: Gauge, title: 'Each one is scored', body: 'Four parts (skills, experience, education, text similarity) are combined into one 0 to 100 total.' },
  { icon: ListChecks, title: 'You decide', body: 'Rank, filter, compare, shortlist and export. “Why” shows the arithmetic behind every number.' },
]

interface Param {
  name: string
  value: string
  what: string
}

// Set per job, in the job form and the ranking page.
const JOB_PARAMS: Param[] = [
  { name: 'Job description', value: 'free text', what: 'Every résumé is compared with it, by keywords and by meaning.' },
  { name: 'Required skills', value: 'tags', what: 'Skills coverage is the share of them found in the résumé, aliases included.' },
  { name: 'Minimum experience', value: 'years, 0 = none', what: 'Sets the experience score. With no minimum, experience is left out of the total.' },
  { name: 'Minimum education', value: 'none · diploma · bachelor · master · PhD', what: 'Sets the education score. With no minimum, education is left out of the total.' },
  { name: 'Weights', value: 'four sliders, always 100%', what: 'How much skills, experience, education and text similarity count. Default 40 / 25 / 15 / 20.' },
  { name: 'Blind screening', value: 'on or off', what: 'Hides identity from the scorer and, until shortlisting, from the screen.' },
]

// Fixed in the code (ml-service/analyzer.py, semantic.py, parsing.py and server/src/*).
const SYSTEM_PARAMS: Param[] = [
  { name: 'Keyword full score', value: 'TF-IDF cosine 0.40', what: 'A keyword similarity of 0.40 counts as 100, because real matches rarely go higher.' },
  { name: 'Text blend', value: '40% keywords · 60% meaning', what: 'How keyword and SBERT similarity are mixed into the text similarity score.' },
  { name: 'Meaning band', value: '0.25 → 0 · 0.75 → 100', what: 'How a raw SBERT similarity is stretched onto 0 to 100.' },
  { name: 'Chunking', value: '160 words, 16 chunks max', what: 'How a long résumé is cut up for the language model.' },
  { name: 'Education tiers', value: 'diploma 1 · bachelor 2 · master 3 · PhD 4', what: 'Below the minimum, the score is the candidate’s tier divided by the required tier.' },
  { name: 'Years of experience', value: 'overlaps merged', what: 'Overlapping jobs count once. A date with only a year is treated as mid-year.' },
  { name: 'Scan detection', value: 'under 40 characters of text', what: 'A PDF with that little text is read with OCR instead.' },
  { name: 'OCR', value: '300 dpi · 6 pages · flag under 85%', what: 'How scans are read, and when a résumé is marked “check parsing”.' },
  { name: 'Upload limits', value: '10 MB per file · 200 files', what: 'Checked in the browser and again on the server.' },
  { name: 'Queue', value: '2 at a time · 60 s limit', what: 'How many résumés are read at once, and how long one may take.' },
]

const TECH: { title: string; blurb: string; items: { name: string; use: string }[] }[] = [
  {
    title: 'What you see',
    blurb: 'The web app',
    items: [
      { name: 'React 19 + TypeScript', use: 'the screens, with types that catch mistakes early' },
      { name: 'Vite', use: 'fast development and the production build' },
      { name: 'Tailwind CSS 4', use: 'styling from one set of design tokens' },
      { name: 'React Router', use: 'the pages and the role-based access' },
      { name: 'Recharts · jsPDF', use: 'analytics charts · the PDF export' },
    ],
  },
  {
    title: 'What runs the app',
    blurb: 'The API server',
    items: [
      { name: 'Node.js + Express 5', use: 'the API, the queue and the score arithmetic' },
      { name: 'Mongoose', use: 'models for users, jobs, résumés, scores and audit entries' },
      { name: 'multer', use: 'receiving and saving uploaded files' },
      { name: 'JWT + bcrypt', use: 'login, 7-day sessions, hashed passwords' },
    ],
  },
  {
    title: 'What reads and scores',
    blurb: 'The ML service',
    items: [
      { name: 'Python 3.11 + FastAPI', use: 'the service the API calls for each résumé' },
      { name: 'PyMuPDF · python-docx', use: 'reading text from PDF and Word files' },
      { name: 'RapidOCR (ONNX)', use: 'reading scanned pages, on a CPU' },
      { name: 'spaCy PhraseMatcher', use: 'finding skills and their aliases' },
      { name: 'scikit-learn TF-IDF', use: 'the keyword similarity' },
      { name: 'sentence-transformers (SBERT)', use: 'the meaning similarity, on PyTorch' },
    ],
  },
  {
    title: 'What writes',
    blurb: 'The explanation and interview questions',
    items: [
      { name: 'Ollama + Qwen 2.5 3B', use: 'a small language model that runs on this computer and puts the scores into words' },
      { name: 'Facts only', use: 'it is given scores and counts, never a name, contact detail, school or employer' },
      { name: 'Fact check', use: 'an answer that mentions a number or skill that is not in the facts is thrown away' },
      { name: 'Standard text', use: 'if the model is not running, the same facts produce a plain summary instead' },
    ],
  },
  {
    title: 'What remembers',
    blurb: 'Data and trust',
    items: [
      { name: 'MongoDB Atlas', use: 'users, jobs, résumés, scores and the audit log' },
      { name: 'Audit log', use: 'every scoring run, with inputs and weights; entries cannot be edited or deleted' },
      { name: 'Roles', use: 'recruiters see their own jobs; admins see usage and the audit trail' },
    ],
  },
]

const LIMITS = [
  'The total is a decision aid, not a decision. You make the call.',
  'The written explanation and the interview questions come from a small AI model. A fact check blocks invented numbers and skills, but it can still word things plainly or miss a nuance, and it only knows what the parser found. Treat it as a starting point.',
  'Experience counts total years, not years in a relevant field.',
  'Reading résumés relies on patterns, so very unusual layouts can be missed. Low-confidence reads are flagged “check parsing”.',
  'OCR can misread a poor scan, and only the first 6 pages are read.',
  'Blind screening removes the identity details SmartHire can find. It reduces bias; it does not remove it, and the fairness card is a process indicator, not a bias audit.',
  'The meaning score’s band (0.25 to 0.75) was chosen from measurements and still needs a labelled evaluation set.',
]

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'upload', label: 'What happens on upload' },
  { id: 'system', label: 'The system' },
  { id: 'score', label: 'The score' },
  { id: 'sbert', label: 'SBERT' },
  { id: 'parameters', label: 'Parameters' },
  { id: 'tech', label: 'Technology' },
  { id: 'trust', label: 'Fairness and limits' },
]

function Section({ id, eyebrow, title, lead, children }: { id: string; eyebrow: string; title: string; lead: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="mt-16 scroll-mt-8">
      <Reveal>
        <p className="text-xs font-medium uppercase tracking-wide text-gold-ink">{eyebrow}</p>
        <h2 id={`${id}-heading`} className="mt-2 font-heading text-xl font-medium">
          {title}
        </h2>
        <p className="mt-2 max-w-3xl text-sm text-muted">{lead}</p>
      </Reveal>
      <div className="mt-8">{children}</div>
    </section>
  )
}

function ParamTable({ title, rows }: { title: string; rows: Param[] }) {
  return (
    <div className="card overflow-hidden">
      <h3 className="border-b border-line px-6 py-4 font-heading text-lg font-semibold">{title}</h3>
      <dl className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.name} className="grid gap-x-6 gap-y-1 px-6 py-4 md:grid-cols-[200px_1fr]">
            <dt className="text-sm font-medium">{r.name}</dt>
            <dd className="text-sm">
              <span className="rounded-ui bg-paper px-2 py-0.5 font-mono text-xs text-navy">{r.value}</span>
              <span className="mt-1.5 block text-muted">{r.what}</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export default function HowItWorks() {
  return (
    <div className="container-page py-12">
      <header>
        <p className="text-xs font-medium uppercase tracking-wide text-gold-ink">How SmartHire works</p>
        <h1 className="mt-2 max-w-3xl font-heading text-2xl font-medium leading-tight">From a pile of résumés to a ranked list you can explain.</h1>
        <p className="mt-4 max-w-3xl text-base text-muted">
          SmartHire reads every résumé against your job description, scores it in four parts, and shows the arithmetic behind every number. This page walks through what happens, what the numbers mean, and the technology behind it.
        </p>
        <nav aria-label="On this page" className="mt-8 flex flex-wrap gap-2">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="chip t-ui hover:border-navy">
              {s.label}
            </a>
          ))}
        </nav>
      </header>

      {/* 1. overview */}
      <Section id="overview" eyebrow="01 · The journey" title="Five steps, from job to decision" lead="This is the whole flow in one glance. Each step is explained in more detail further down.">
        <ol className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
          {JOURNEY.map((s, i) => {
            const Icon = s.icon
            return (
              <li key={s.title} className="flex flex-1 flex-col items-stretch gap-3 lg:flex-row lg:items-center">
                <Reveal delay={i * 70} className="flex-1 lg:h-full">
                  <div className="card h-full p-6">
                    <div className="flex items-center justify-between">
                      <span className="flex h-10 w-10 items-center justify-center rounded-ui bg-gold-tint text-gold-ink" aria-hidden>
                        <Icon size={20} />
                      </span>
                      <span className="text-xs font-medium tabular-nums text-faint">{i + 1} / {JOURNEY.length}</span>
                    </div>
                    <h3 className="mt-4 font-heading text-lg font-semibold">{s.title}</h3>
                    <p className="mt-2 text-sm text-muted">{s.body}</p>
                  </div>
                </Reveal>
                {i < JOURNEY.length - 1 && (
                  <span className="flex justify-center text-gold" aria-hidden>
                    <ChevronRight size={20} className="nudge-x hidden lg:block" />
                    <ArrowDown size={20} className="nudge-y lg:hidden" />
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </Section>

      {/* 2. upload pipeline */}
      <Section id="upload" eyebrow="02 · The pipeline" title="What happens when you upload a résumé" lead="Nine steps, from the moment you drop a file to the moment it appears in your ranking. The coloured label on each step says where the work happens.">
        <UploadFlow />
      </Section>

      {/* 3. architecture */}
      <Section id="system" eyebrow="03 · The system" title="Three programs and a database" lead="The web app handles what you see, the API server handles accounts, files and the score arithmetic, and a separate Python service does the reading and the AI. They are kept apart so the heavy work never slows the screens. Dashes show which way data moves.">
        <Reveal>
          <div className="card p-6">
            <Architecture />
          </div>
        </Reveal>
      </Section>

      {/* 4. the score */}
      <Section id="score" eyebrow="04 · The calculation" title="How the score is worked out" lead="Every résumé gets four scores out of 100. They are combined using the weights you set for the job. Parts a job does not use are left out, and their weight is shared among the others, so the total always stays on a 0 to 100 scale.">
        <ScorePlayground />
        <Reveal>
          <div className="card mt-6 p-6">
            <h3 className="font-heading text-lg font-semibold">What recalculates when you change something</h3>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <div className="rounded-ui bg-ok-tint px-4 py-3">
                <p className="text-sm font-semibold text-ok">Instant, no re-reading</p>
                <p className="mt-1 text-sm text-muted">Moving a weight slider, or changing the minimum experience or education. The totals are re-worked from the stored parts and the ranking re-orders at once.</p>
              </div>
              <div className="rounded-ui bg-gold-tint px-4 py-3">
                <p className="text-sm font-semibold text-gold-ink">Re-scored through the ML service</p>
                <p className="mt-1 text-sm text-muted">Changing the job description, the required skills, or blind screening. Every résumé is read again, and your shortlist and reject decisions are kept.</p>
              </div>
            </div>
          </div>
        </Reveal>
      </Section>

      {/* 5. sbert */}
      <Section id="sbert" eyebrow="05 · The AI part" title="Understanding meaning with SBERT" lead="SBERT (Sentence-BERT) is a small language model that turns a piece of text into numbers that capture what it means. SmartHire uses it for the text similarity part of the score, so a résumé can match a job even when it uses different words.">
        <SbertExplainer />
      </Section>

      {/* 6. parameters */}
      <Section id="parameters" eyebrow="06 · The parameters" title="What you set, and what is fixed" lead="You control the first list for every job. The second list is built into the system. These are the exact values the code uses.">
        <div className="grid gap-6">
          <Reveal>
            <ParamTable title="What you set for each job" rows={JOB_PARAMS} />
          </Reveal>
          <Reveal>
            <ParamTable title="What is fixed in the system" rows={SYSTEM_PARAMS} />
          </Reveal>
        </div>
      </Section>

      {/* 7. technology */}
      <Section id="tech" eyebrow="07 · The technology" title="What it is built with" lead="Each layer uses mature, open-source tools. Scoring runs on an ordinary CPU, and no résumé data is sent to an outside AI service: even the written explanations come from a small model running on the same computer.">
        <div className="grid gap-6 md:grid-cols-2">
          {TECH.map((g, i) => (
            <Reveal key={g.title} delay={(i % 2) * 60}>
              <div className="card h-full p-6">
                <p className="text-xs font-medium uppercase tracking-wide text-faint">{g.blurb}</p>
                <h3 className="mt-1 font-heading text-lg font-semibold">{g.title}</h3>
                <ul className="mt-4 divide-y divide-line">
                  {g.items.map((t) => (
                    <li key={t.name} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5 text-sm first:pt-0 last:pb-0">
                      <span className="font-medium">{t.name}</span>
                      <span className="text-muted">{t.use}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* 8. fairness and limits */}
      <Section id="trust" eyebrow="08 · Trust" title="Fairness, accountability and honest limits" lead="A ranking is only useful if you can trust where it came from. Here is what SmartHire does about that, and where it falls short.">
        <div className="grid gap-6 md:grid-cols-2">
          <Reveal>
            <div className="card h-full p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-ui bg-gold-tint text-gold-ink" aria-hidden>
                <ShieldCheck size={18} />
              </span>
              <h3 className="mt-4 font-heading text-lg font-semibold">Blind screening</h3>
              <p className="mt-2 text-sm text-muted">
                When on, a copy of each résumé is stripped of the name, email and phone, gender-coded words, age details and school names before scoring, and each removal is checked. Names, contact details and school names stay hidden on screen until a candidate is shortlisted. In a test, the same résumé with the name and he/she swapped scored identically.
              </p>
            </div>
          </Reveal>
          <Reveal delay={60}>
            <div className="card h-full p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-ui bg-gold-tint text-gold-ink" aria-hidden>
                <History size={18} />
              </span>
              <h3 className="mt-4 font-heading text-lg font-semibold">An audit trail</h3>
              <p className="mt-2 text-sm text-muted">
                Every scoring run is logged with its inputs, each part’s score and weight, and the time it took. Decisions, weight changes and edits are logged too. The log cannot be edited or deleted, and in blind jobs it never stores a candidate’s name.
              </p>
            </div>
          </Reveal>
        </div>
        <Reveal>
          <div className="card mt-6 p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-ui bg-gold-tint text-gold-ink" aria-hidden>
                <TriangleAlert size={18} />
              </span>
              <h3 className="font-heading text-lg font-semibold">Limits to keep in mind</h3>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm text-muted">
              {LIMITS.map((l) => (
                <li key={l} className="flex gap-3">
                  <span className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-gold" aria-hidden />
                  <span>{l}</span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </Section>

      <Reveal>
        <div className="card mt-16 flex flex-wrap items-center justify-between gap-6 p-6">
          <div>
            <h2 className="font-heading text-lg font-semibold">Ready to see it on your own résumés?</h2>
            <p className="mt-1 text-sm text-muted">Create a job, upload some résumés, and use the “Why” button on any candidate.</p>
          </div>
          <Link to="/jobs" className="btn btn-primary">
            Go to your jobs
          </Link>
        </div>
      </Reveal>
    </div>
  )
}
