import type { ReactNode } from 'react'
import { Briefcase, Code, GraduationCap, Link2, MapPin, Rocket, type LucideIcon } from 'lucide-react'
import Reveal from '../components/Reveal'
import { developer, type LinkItem, type TimelineItem } from '../content/developer'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

function CardTitle({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-ui bg-gold-tint text-gold-ink" aria-hidden>
        <Icon size={18} />
      </span>
      <h2 className="font-heading text-lg font-semibold">{children}</h2>
    </div>
  )
}

const TBA = <span className="text-faint">To be added</span>

function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <ol className="mt-5 space-y-5">
      {items.map((t) => (
        <li key={`${t.title}-${t.place}`} className="relative border-l border-line pl-5">
          <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-gold" aria-hidden />
          <p className="text-sm font-semibold">{t.placeholder ? TBA : t.title}</p>
          <p className="mt-0.5 text-sm text-muted">{t.placeholder ? TBA : `${t.place} · ${t.period}`}</p>
          {t.note && !t.placeholder && <p className="mt-1 text-sm text-muted">{t.note}</p>}
        </li>
      ))}
    </ol>
  )
}

function LinkRow({ l }: { l: LinkItem }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
      <span className="text-muted">{l.label}</span>
      {l.placeholder ? TBA : l.href ? (
        <a href={l.href} target="_blank" rel="noreferrer" className="link truncate">
          {l.href.replace(/^mailto:|^https?:\/\//, '')}
        </a>
      ) : (
        <span>{l.label}</span>
      )}
    </li>
  )
}

export default function Developer() {
  const d = developer

  return (
    <div className="container-page py-12">
      <header className="card flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
        <span className="flex h-20 w-20 flex-none items-center justify-center rounded-full bg-gold-tint font-heading text-xl font-medium text-gold-ink" aria-hidden>
          {initials(d.name)}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-gold-ink">The developer</p>
          <h1 className="mt-1 font-heading text-2xl font-medium leading-tight">{d.name}</h1>
          <p className="mt-1 text-base font-medium">{d.role}</p>
          <p className="mt-2 max-w-2xl text-sm text-muted">{d.tagline}</p>
          {d.location && (
            <p className="mt-3 flex items-center gap-1.5 text-sm text-muted">
              <MapPin size={14} aria-hidden /> {d.location}
            </p>
          )}
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <Reveal>
            <section className="card p-6">
              <CardTitle icon={Code}>About me</CardTitle>
              <div className="mt-4 space-y-3 text-sm text-muted">
                {d.about.map((p) => (
                  <p key={p.slice(0, 32)}>{p}</p>
                ))}
              </div>
            </section>
          </Reveal>

          <Reveal>
            <section className="card p-6">
              <CardTitle icon={Rocket}>Featured project</CardTitle>
              <h3 className="mt-4 font-heading text-lg font-semibold">{d.project.name}</h3>
              <p className="mt-2 text-sm text-muted">{d.project.summary}</p>
              <ul className="mt-4 space-y-2 text-sm text-muted">
                {d.project.highlights.map((h) => (
                  <li key={h} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-gold" aria-hidden />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
              <ul className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                {d.project.stack.map((s) => (
                  <li key={s} className="chip">
                    {s}
                  </li>
                ))}
              </ul>
            </section>
          </Reveal>

          <div className="grid gap-6 md:grid-cols-2">
            <Reveal className="h-full">
              <section className="card h-full p-6">
                <CardTitle icon={GraduationCap}>Education</CardTitle>
                <Timeline items={d.education} />
              </section>
            </Reveal>
            <Reveal delay={60} className="h-full">
              <section className="card h-full p-6">
                <CardTitle icon={Briefcase}>Projects and achievements</CardTitle>
                <Timeline items={d.experience} />
              </section>
            </Reveal>
          </div>
        </div>

        <aside className="space-y-6">
          <Reveal>
            <section className="card p-6">
              <h2 className="font-heading text-lg font-semibold">At a glance</h2>
              <dl className="mt-4 divide-y divide-line">
                {d.facts.map((f) => (
                  <div key={f.label} className="py-2.5 first:pt-0 last:pb-0">
                    <dt className="text-xs text-faint">{f.label}</dt>
                    <dd className="mt-0.5 text-sm font-medium">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </Reveal>

          <Reveal delay={60}>
            <section className="card p-6">
              <h2 className="font-heading text-lg font-semibold">Skills</h2>
              <div className="mt-4 space-y-4">
                {d.skills.map((g) => (
                  <div key={g.group}>
                    <p className="text-xs font-medium text-faint">{g.group}</p>
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {g.items.map((s) => (
                        <li key={s} className="chip">
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          </Reveal>

          <Reveal delay={120}>
            <section className="card p-6">
              <CardTitle icon={Link2}>Get in touch</CardTitle>
              <ul className="mt-4 divide-y divide-line">
                {d.links.map((l) => (
                  <LinkRow key={l.label} l={l} />
                ))}
              </ul>
            </section>
          </Reveal>
        </aside>
      </div>
    </div>
  )
}
