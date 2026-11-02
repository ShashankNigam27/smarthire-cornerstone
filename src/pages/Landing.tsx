import { Link } from 'react-router-dom'
import { ArrowRight, Brain, CircleCheck, History, ListChecks, ScanText, ShieldCheck, type LucideIcon } from 'lucide-react'
import { homePath, useAuth } from '../lib/auth'
import Reveal from '../components/Reveal'
import SelectingPhrase from '../components/SelectingPhrase'
import { PARTS, RECOMMENDED, breakdown } from '../lib/weights'

const BAR: Record<string, string> = { skills: 'bg-navy', experience: 'bg-gold', education: 'bg-ok', text: 'bg-faint' }

// An illustration of what every candidate comes with (the same arithmetic as the "Why" button), not real candidate data.
const EXAMPLE = breakdown(
  RECOMMENDED,
  { skills: 80, experience: 87, education: 67, text: 66 },
  { skills: true, experience: true, education: true, text: true },
)

const PILLARS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: ListChecks, title: 'Explained, not just scored', body: 'Every total shows its arithmetic: skills, experience, education and text similarity, each with its weight.' },
  { icon: Brain, title: 'Reads for meaning', body: 'An AI language model matches what a résumé says, not only the words it happens to use.' },
  { icon: ShieldCheck, title: 'Fairer by design', body: 'Blind screening hides names, contact details, gender terms, age and school names until you shortlist.' },
  { icon: History, title: 'Accountable', body: 'Every scoring run is logged with its inputs and weights, and the log cannot be edited.' },
]

const STEPS = [
  { title: 'Post a job', body: 'Paste the description, list the skills, and set the minimum experience and education the role needs.' },
  { title: 'Upload résumés', body: 'Drop in PDF or Word files, scans included, up to 200 at a time. Each one is read and scored.' },
  { title: 'Read the ranking', body: 'Candidates are ordered by fit. Open any one to see exactly why it scored the way it did.' },
]

const SEEN = [
  'A total out of 100, built from four parts you can re-weight live',
  'The required skills found in the résumé, and the ones missing',
  'Experience in years and the highest degree, set against your minimums',
  'A plain sentence on any gap, such as “0.8 years short of the 6 required”',
  'Compare up to three candidates side by side, then shortlist and export',
]

export default function Landing() {
  const { user } = useAuth()
  const primary = user ? homePath(user.role) : '/signup'
  const primaryLabel = user ? (user.role === 'admin' ? 'Go to user management' : 'Go to your jobs') : 'Create a recruiter account'

  return (
    <div>
      {/* hero */}
      <section className="container-page pb-16 pt-12 text-center md:pb-24 md:pt-[4.5rem]">
        <Reveal>
          <h1 className="display mx-auto max-w-5xl">
            Rank with clarity.
            <br />
            <em className="text-gold">
              <SelectingPhrase text="See the reasoning" />
            </em>
            <br />
            behind every score.
          </h1>
        </Reveal>

        <Reveal delay={90}>
          <p className="mx-auto mt-8 max-w-2xl text-base text-muted md:text-lg">
            SmartHire reads every résumé against your job description and ranks candidates by fit, with the matched and missing skills and the arithmetic behind each number, so the decision stays yours.
          </p>
        </Reveal>

        <Reveal delay={170}>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
            <Link to={primary} className="btn btn-primary px-6">
              {primaryLabel}
              <ArrowRight size={16} aria-hidden />
            </Link>
            {user ? (
              user.role === 'recruiter' && (
                <Link to="/how-it-works" className="link text-sm">
                  See how it works
                </Link>
              )
            ) : (
              <Link to="/login" className="link text-sm">
                I already have an account
              </Link>
            )}
          </div>
        </Reveal>

        {/* the thing a recruiter gets for every candidate */}
        <Reveal delay={250}>
          <div className="card mx-auto mt-16 max-w-3xl p-6 text-left md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-faint">What you get for every candidate</p>
                <h2 className="mt-1 font-heading text-lg font-semibold">Why this résumé scored {EXAMPLE.overall}</h2>
              </div>
              <span className="rounded-full bg-gold-tint px-3 py-1 text-xs font-medium text-gold-ink">Example</span>
            </div>

            <div className="mt-5 flex h-3 w-full overflow-hidden rounded-ui bg-paper" role="img" aria-label={`Example total ${EXAMPLE.overall} out of 100, split into four parts`}>
              {EXAMPLE.rows.map((r) => (
                <div key={r.key} className={BAR[r.key]} style={{ width: `${r.points}%` }} />
              ))}
            </div>

            <dl className="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
              {EXAMPLE.rows.map((r) => (
                <div key={r.key} className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-muted">
                    <span className={`inline-block h-2.5 w-2.5 rounded-full ${BAR[r.key]}`} aria-hidden />
                    {PARTS.find((p) => p.key === r.key)?.label}
                  </dt>
                  <dd className="tabular-nums">
                    {r.score} × {Math.round(r.weight * 100)}% = {Math.round(r.points * 10) / 10}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </Reveal>
      </section>

      {/* pillars */}
      <section className="border-y border-line bg-white py-16 md:py-20">
        <div className="container-page">
          <Reveal>
            <h2 className="heading-mixed mx-auto max-w-3xl text-center text-xl leading-tight">
              A ranking you can <em className="text-gold">defend</em>, not a black box.
            </h2>
          </Reveal>
          <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PILLARS.map((p, i) => {
              const Icon = p.icon
              return (
                <li key={p.title}>
                  <Reveal delay={i * 70} className="h-full">
                    <div className="h-full rounded-ui border border-line bg-page p-6">
                      <span className="flex h-10 w-10 items-center justify-center rounded-ui bg-gold-tint text-gold-ink" aria-hidden>
                        <Icon size={20} />
                      </span>
                      <h3 className="mt-5 font-heading text-lg font-semibold">{p.title}</h3>
                      <p className="mt-2 text-sm text-muted">{p.body}</p>
                    </div>
                  </Reveal>
                </li>
              )
            })}
          </ul>
        </div>
      </section>

      {/* steps */}
      <section id="how" className="container-page scroll-mt-8 py-16 md:py-24">
        <Reveal>
          <h2 className="heading-mixed text-xl leading-tight">
            From a pile of résumés to <em className="text-gold">a shortlist</em> in three steps.
          </h2>
        </Reveal>
        <ol className="mt-12 grid gap-10 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <Reveal delay={i * 90}>
                <p className="font-heading text-2xl font-normal italic leading-none text-gold">{i + 1}</p>
                <h3 className="mt-4 font-heading text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted">{s.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* what you see */}
      <section className="border-t border-line bg-white py-16 md:py-20">
        <div className="container-page grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
          <Reveal>
            <h2 className="heading-mixed text-xl leading-tight">
              Everything you need to <em className="text-gold">decide</em>, on one screen.
            </h2>
            <p className="mt-4 max-w-md text-sm text-muted">Nothing is hidden behind a single number. Each part of the score can be opened, questioned and re-weighted.</p>
          </Reveal>
          <Reveal delay={90}>
            <ul className="space-y-4">
              {SEEN.map((s) => (
                <li key={s} className="flex gap-3 text-base">
                  <CircleCheck size={20} className="mt-0.5 flex-none text-ok" aria-hidden />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* closing call to action */}
      <section className="container-page py-16 text-center md:py-24">
        <Reveal>
          <ScanText size={28} className="mx-auto text-gold" aria-hidden />
          <h2 className="display mx-auto mt-6 max-w-4xl !text-[clamp(2rem,5vw,3.5rem)]">
            Ready to see <em className="text-gold">why</em>?
          </h2>
          <div className="mt-8 flex justify-center">
            <Link to={primary} className="btn btn-primary px-6">
              {primaryLabel}
              <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
        </Reveal>
      </section>
    </div>
  )
}
