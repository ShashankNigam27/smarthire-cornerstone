import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import type { RankedCandidate, Ranking, RankingQuery, ScoreStatus, Weights } from '../types'
import { applicable, breakdown, partsOf, withDefaults } from './weights'

export interface Notice {
  text: string
  tone: 'ok' | 'bad'
}

const STATUS_TEXT: Record<ScoreStatus, string> = {
  shortlisted: 'shortlisted',
  rejected: 'rejected',
  under_review: 'marked under review',
  pending: 'moved back to unreviewed',
}

// Mirrors the server (server/src/scoring.js): the weighted total over the parts this job uses, best first.
// Only used when the whole list is loaded; a paged list cannot be re-ordered here, so it waits for the server.
function reweigh(ranking: Ranking, w: Weights): Ranking {
  const blind = ranking.job.blindScreeningEnabled
  const use = applicable(ranking.job)
  const named = ranking.candidates.map((c) => ({ ...c, overallScore: breakdown(w, partsOf(c), use).overall }))
  named.sort((a, b) => b.overallScore - a.overallScore || b.skillScore - a.skillScore)
  const candidates = named.map((c, i) => ({ ...c, rank: i + 1, candidateName: blind ? `Candidate #${i + 1}` : c.candidateName }))
  return { ...ranking, job: { ...ranking.job, scoringWeights: w }, candidates }
}

// A value that follows `value` after it has stopped changing for `ms`: typing in a filter box asks the server once, not per key.
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(value), ms)
    return () => window.clearTimeout(t)
  }, [value, ms])
  return settled
}

// With a `query` that has a `limit`, the list is one page and the server does the filtering and sorting. Without one, every
// candidate is loaded (compare, the candidate page).
export function useRanking(jobId: string, query?: RankingQuery) {
  const [ranking, setRanking] = useState<Ranking | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const paged = query?.limit !== undefined
  const queryKey = JSON.stringify(query ?? {})
  const latest = useRef(0)

  const load = useCallback(async () => {
    const request = ++latest.current
    try {
      const r = await api.getRanking(jobId, query)
      if (request !== latest.current) return // a newer request has been sent; this answer is out of date
      setRanking({ ...r, job: { ...r.job, scoringWeights: withDefaults(r.job.scoringWeights) } })
      setError('')
    } catch (e) {
      if (request !== latest.current) return
      setError(e instanceof Error ? e.message : 'Could not load ranking')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `query` is tracked through queryKey
  }, [jobId, queryKey])

  useEffect(() => {
    load()
  }, [load])

  const active = ranking?.processing.filter((p) => p.parseStatus !== 'failed').length ?? 0
  useEffect(() => {
    if (active === 0) return
    const t = window.setInterval(load, 2000)
    return () => window.clearInterval(t)
  }, [active, load])

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(t)
  }, [notice])

  const patchCandidate = (scoreId: string, status: ScoreStatus) =>
    setRanking((r) => r && { ...r, candidates: r.candidates.map((c) => (c.scoreId === scoreId ? { ...c, status } : c)) })

  const setStatus = useCallback(
    async (candidate: RankedCandidate, status: ScoreStatus) => {
      const previous = candidate.status
      patchCandidate(candidate.scoreId, status)
      try {
        await api.setStatus(candidate.scoreId, status)
        setNotice({ text: `${candidate.candidateName} ${STATUS_TEXT[status]}.`, tone: 'ok' })
        if (paged) await load() // the tab counts, and who belongs on this page, may have changed
      } catch (e) {
        patchCandidate(candidate.scoreId, previous)
        setNotice({ text: `Could not update ${candidate.candidateName}: ${e instanceof Error ? e.message : 'try again'}`, tone: 'bad' })
      }
    },
    [paged, load],
  )

  const saveTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(saveTimer.current), [])

  const changeWeights = useCallback(
    (w: Weights) => {
      // A full list is re-ordered at once while a slider moves. A page is not, because the people who belong on it change: the
      // sliders move and the server's order arrives as soon as the new weights are saved.
      setRanking((r) => r && (paged ? { ...r, job: { ...r.job, scoringWeights: w } } : reweigh(r, w)))
      window.clearTimeout(saveTimer.current)
      saveTimer.current = window.setTimeout(async () => {
        try {
          await api.setWeights(jobId, w)
          await load()
          setNotice({ text: 'Weights saved. Scores updated for every candidate.', tone: 'ok' })
        } catch (e) {
          await load()
          setNotice({ text: `Could not save the weights: ${e instanceof Error ? e.message : 'try again'}`, tone: 'bad' })
        }
      }, 450)
    },
    [jobId, load, paged],
  )

  const notify = useCallback((text: string, tone: Notice['tone']) => setNotice({ text, tone }), [])

  return { ranking, error, notice, active, setStatus, notify, changeWeights, reload: load }
}
