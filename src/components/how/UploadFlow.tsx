import { Brain, Database, EyeOff, FileSearch, FileUp, Gauge, ListChecks, Monitor, ScanText, Server, Timer, type LucideIcon } from 'lucide-react'
import Reveal from '../Reveal'

type Lane = 'you' | 'api' | 'queue' | 'ml' | 'db'

const LANES: Record<Lane, { label: string; cls: string }> = {
  you: { label: 'Your browser', cls: 'border border-navy text-navy' },
  api: { label: 'API server', cls: 'bg-navy text-white' },
  queue: { label: 'Background queue', cls: 'bg-gold-tint text-gold-ink' },
  ml: { label: 'ML service', cls: 'bg-ok-tint text-ok' },
  db: { label: 'Database', cls: 'bg-paper text-muted' },
}

interface Step {
  lane: Lane
  icon: LucideIcon
  title: string
  body: string
  tags: string[]
  produces: string
}

// Every statement here matches what the code does (server/src/routes.js, pipeline.js, scoring.js and ml-service/*.py).
const STEPS: Step[] = [
  {
    lane: 'you',
    icon: FileUp,
    title: 'You drop the files',
    body: 'The browser checks each file before sending it: PDF or Word (.docx), at most 10 MB, up to 200 at a time. Anything else is refused on the spot with the reason.',
    tags: ['React', 'File checks'],
    produces: 'A list of files ready to send',
  },
  {
    lane: 'api',
    icon: Server,
    title: 'The API receives and saves them',
    body: 'Each file is saved under a random name (never the original) and a résumé record is created as “pending”. The API answers straight away with one id per file, so your screen can follow every résumé while the work happens in the background.',
    tags: ['Express', 'multer', 'MongoDB'],
    produces: 'Résumé records, an audit entry, one id per file',
  },
  {
    lane: 'queue',
    icon: Timer,
    title: 'Each résumé waits its turn',
    body: 'A background worker handles two résumés at a time, so a batch of 200 never freezes the app. Before sending anything it checks that the language model (SBERT) is ready, so every résumé in a job is scored the same way.',
    tags: ['In-process queue', 'Concurrency 2'],
    produces: 'Status moves to “reading”',
  },
  {
    lane: 'ml',
    icon: ScanText,
    title: 'The file is opened and read',
    body: 'The real file type is decided from the file’s first bytes, not its name. PDFs are read with PyMuPDF; Word files with python-docx (header, paragraphs and tables, in order). A PDF with almost no text (under 40 characters) is a scan, so it is read with OCR instead: up to 6 pages at 300 dpi, with the reading confidence recorded.',
    tags: ['PyMuPDF', 'python-docx', 'RapidOCR'],
    produces: 'Plain text, file type, OCR confidence',
  },
  {
    lane: 'ml',
    icon: FileSearch,
    title: 'The résumé is understood',
    body: 'Rules and patterns pick out the name, contact details, the sections, every job with its dates (overlapping jobs are merged so years are not counted twice), each degree with its level, field, school and year, and certifications. Anything that looks unreliable becomes a “check parsing” warning.',
    tags: ['Rules and patterns', 'Date parsing'],
    produces: 'Structured fields: experience, education, contact',
  },
  {
    lane: 'ml',
    icon: EyeOff,
    title: 'Identity is removed (blind screening only)',
    body: 'If the job is blind, a copy of the text is stripped of the name, email and phone, gender-coded words, age details and school names. Only that copy is scored. The original text is never changed, and each removal is checked before it counts.',
    tags: ['Redaction', 'Verified removal'],
    produces: 'Scoring text without identity, a list of removed fields',
  },
  {
    lane: 'ml',
    icon: Brain,
    title: 'Skills and text similarity are scored',
    body: 'Skills coverage comes from matching the job’s required skills (and their aliases) in the text with spaCy. Text similarity blends keyword overlap (TF-IDF, 40%) with meaning (SBERT, 60%) between the résumé and the job description.',
    tags: ['spaCy', 'scikit-learn', 'SBERT'],
    produces: 'Skills score, keyword score, meaning score, text score',
  },
  {
    lane: 'api',
    icon: Gauge,
    title: 'Experience and education are added, and the total is worked out',
    body: 'From the parsed years and degree, and the job’s minimums, the API works out the experience and education scores. It then combines all four parts with the job’s weights into one 0–100 total, saves it, marks the résumé parsed, and writes an audit entry with every part and weight.',
    tags: ['scoring.js', 'MongoDB', 'Audit log'],
    produces: 'A score record and an audit entry',
  },
  {
    lane: 'you',
    icon: ListChecks,
    title: 'It appears in your ranking',
    body: 'Your upload screen checks each file’s status every second or two (waiting, reading, done, or failed with the reason). The ranking sorts by total score, and the “Why” button shows the arithmetic behind each number.',
    tags: ['Polling', 'Ranking'],
    produces: 'A ranked, explainable list',
  },
]

export default function UploadFlow() {
  return (
    <div>
      <ol className="relative space-y-6">
        <span className="absolute bottom-6 left-[19px] top-6 w-px bg-line" aria-hidden />
        {STEPS.map((s, i) => {
          const lane = LANES[s.lane]
          const Icon = s.icon
          return (
            <li key={s.title} className="relative pl-14">
              <Reveal delay={Math.min(i, 3) * 40}>
                <span className="absolute left-0 top-5 flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white text-navy shadow-hair" aria-hidden>
                  <Icon size={18} />
                </span>
                <div className="card p-6">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs font-medium tabular-nums text-faint">Step {i + 1}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${lane.cls}`}>{lane.label}</span>
                  </div>
                  <h3 className="mt-3 font-heading text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm text-muted">{s.body}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4">
                    <ul className="flex flex-wrap gap-2">
                      {s.tags.map((t) => (
                        <li key={t} className="chip">
                          {t}
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-faint">
                      <span className="font-medium text-muted">Produces:</span> {s.produces}
                    </p>
                  </div>
                </div>
              </Reveal>
            </li>
          )
        })}
      </ol>

      <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 rounded-ui bg-gold-tint px-6 py-4 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <Monitor size={16} aria-hidden /> How long it takes
        </span>
        <span className="text-muted">
          On a development laptop a normal PDF takes about a second and a scan a few seconds. A big batch is worked through two at a time, and the progress list on the upload screen updates live.
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 rounded-ui bg-paper px-6 py-4 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <Database size={16} aria-hidden /> What is kept
        </span>
        <span className="text-muted">
          The original file, the parsed fields, the score and its parts, and an audit entry. In a blind job the audit entry never stores the candidate’s name or file name.
        </span>
      </div>
    </div>
  )
}
