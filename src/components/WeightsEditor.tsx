import type { Job, Weights } from '../types'
import { PARTS, RECOMMENDED, applicable, rebalance, toPercents } from '../lib/weights'

// Four sliders that always add up to 100%: moving one shares what is left among the others in proportion.
export default function WeightsEditor({
  weights,
  job,
  onChange,
  idPrefix = 'w',
}: {
  weights: Weights
  job: Pick<Job, 'minExperienceYears' | 'minEducationLevel'>
  onChange: (next: Weights) => void
  idPrefix?: string
}) {
  const percents = toPercents(weights)
  const use = applicable(job)
  const unused = PARTS.filter((p) => !use[p.key])

  return (
    <div>
      <div className="space-y-4">
        {PARTS.map((p) => (
          <div key={p.key}>
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <label htmlFor={`${idPrefix}-${p.key}`} className={`font-medium ${use[p.key] ? '' : 'text-faint'}`}>
                {p.label}
                {!use[p.key] && <span className="ml-2 text-xs font-normal">no minimum set, not counted</span>}
              </label>
              <span className="tabular-nums font-semibold">{percents[p.key]}%</span>
            </div>
            <input
              id={`${idPrefix}-${p.key}`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={percents[p.key]}
              onChange={(e) => onChange(rebalance(weights, p.key, Number(e.target.value)))}
              aria-valuetext={`${p.label} ${percents[p.key]} percent`}
              title={p.hint}
              className="mt-1 w-full accent-gold"
            />
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-faint">
          The four always add up to 100%.
          {unused.length > 0 && ` ${unused.map((p) => p.label.toLowerCase()).join(' and ')} ${unused.length === 1 ? 'has' : 'have'} no minimum on this job, so ${unused.length === 1 ? 'its' : 'their'} weight is shared among the others.`}
        </p>
        <button type="button" className="link cursor-pointer text-xs" onClick={() => onChange({ ...RECOMMENDED })}>
          Use recommended (40 / 25 / 15 / 20)
        </button>
      </div>
    </div>
  )
}
