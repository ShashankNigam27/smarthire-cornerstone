import { useEffect, useState } from 'react'
import { Copy, Sparkles } from 'lucide-react'
import { api } from '../lib/api'
import type { AiExplanation, AiQuestions } from '../types'
import { Dots } from './Loader'

const FIT_CLASS: Record<AiExplanation['fit'], string> = {
  'Strong fit': 'bg-ok-tint text-ok',
  'Possible fit': 'bg-gold-tint text-gold-ink',
  'Weak fit': 'bg-bad-tint text-bad',
}

// "qwen2.5:3b" -> "Qwen 2.5 3B"
const modelName = (m?: string | null) => (m ? m.replace(/^qwen2\.5:/i, 'Qwen 2.5 ').replace(/b$/i, 'B') : 'an AI model')

function Source({ source, model, reason, seconds }: { source: 'model' | 'template'; model?: string | null; reason?: string | null; seconds?: number | null }) {
  if (source === 'model') {
    return (
      <p className="mt-3 text-xs text-faint">
        Written by {modelName(model)} on this computer{seconds ? ` in ${seconds} s` : ''}, from the scores above. Check it against the résumé; it is advice, not a decision.
      </p>
    )
  }
  return (
    <p className="mt-3 text-xs text-faint">
      Standard summary built from the scores (no AI model was used).{reason ? ` ${reason}` : ''}
    </p>
  )
}

const seconds = (ms?: number | null) => (ms ? Math.round(ms / 100) / 10 : null)

// The AI part of the question mark: a written explanation of the score (loaded when this opens) and a button for interview questions.
export default function AiInsight({ scoreId }: { scoreId: string }) {
  const [explanation, setExplanation] = useState<AiExplanation | null>(null)
  const [error, setError] = useState('')
  const [questions, setQuestions] = useState<AiQuestions | null>(null)
  const [questionsBusy, setQuestionsBusy] = useState(false)
  const [questionsError, setQuestionsError] = useState('')
  const [copied, setCopied] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    api
      .explain(scoreId)
      .then((r) => alive && setExplanation(r.explanation))
      .catch((e) => alive && setError(e instanceof Error ? e.message : 'Could not load the explanation'))
    return () => {
      alive = false
    }
  }, [scoreId, attempt])

  const generate = async (refresh: boolean) => {
    setQuestionsBusy(true)
    setQuestionsError('')
    try {
      setQuestions((await api.questions(scoreId, refresh)).questions)
    } catch (e) {
      setQuestionsError(e instanceof Error ? e.message : 'Could not generate questions')
    } finally {
      setQuestionsBusy(false)
    }
  }

  const copy = async () => {
    if (!questions) return
    const text = questions.items.map((q, i) => `${i + 1}. ${q.text}`).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setQuestionsError('Could not copy. Select the text and copy it by hand.')
    }
  }

  return (
    <div className="space-y-6">
      <section aria-label="AI explanation" aria-live="polite">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles size={16} aria-hidden /> Why this score, in words
        </h3>
        {!explanation && !error && (
          <p role="status" className="mt-3 flex items-center gap-3 text-sm text-muted">
            <Dots small />
            Writing the explanation…
          </p>
        )}
        {error && (
          <div className="mt-3">
            <p role="alert" className="rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
              {error}
            </p>
            <button
              type="button"
              className="btn btn-secondary mt-2"
              onClick={() => {
                setError('')
                setAttempt((n) => n + 1)
              }}
            >
              Try again
            </button>
          </div>
        )}
        {explanation && (
          <div className="mt-3 text-sm">
            <p>
              <span className={`mr-2 inline-block rounded-ui px-2 py-0.5 text-xs font-semibold ${FIT_CLASS[explanation.fit]}`}>{explanation.fit}</span>
              {explanation.summary}
            </p>
            {explanation.strengths.length > 0 && (
              <ul className="mt-3 space-y-1">
                {explanation.strengths.map((s) => (
                  <li key={s} className="flex gap-2">
                    <span className="font-semibold text-ok" aria-hidden>
                      +
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            )}
            {explanation.concerns.length > 0 && (
              <ul className="mt-2 space-y-1">
                {explanation.concerns.map((s) => (
                  <li key={s} className="flex gap-2">
                    <span className="font-semibold text-bad" aria-hidden>
                      −
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            )}
            <Source source={explanation.source} model={explanation.model} reason={explanation.reason} seconds={seconds(explanation.durationMs)} />
          </div>
        )}
      </section>

      <section aria-label="Interview questions" aria-live="polite" className="border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Interview questions</h3>
          <button type="button" className="btn btn-secondary" onClick={() => generate(questions !== null)} disabled={questionsBusy}>
            {questions ? 'Generate again' : 'Generate questions'}
          </button>
        </div>
        {questionsBusy && (
          <p role="status" className="mt-3 flex items-center gap-3 text-sm text-muted">
            <Dots small />
            Writing questions for this candidate…
          </p>
        )}
        {questionsError && (
          <p role="alert" className="mt-3 rounded-ui bg-bad-tint px-3 py-2 text-sm text-bad">
            {questionsError}
          </p>
        )}
        {!questions && !questionsBusy && !questionsError && <p className="mt-2 text-xs text-faint">Suggested questions based on this candidate’s gaps, strengths and experience.</p>}
        {questions && !questionsBusy && (
          <div className="mt-3 text-sm">
            <ol className="space-y-3">
              {questions.items.map((q, i) => (
                <li key={q.text} className="flex gap-3">
                  <span className="w-5 shrink-0 text-faint tabular-nums">{i + 1}.</span>
                  <span>
                    <span className="block text-xs font-semibold uppercase tracking-wide text-gold-ink">{q.category}</span>
                    {q.text}
                  </span>
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn-secondary mt-4" onClick={copy}>
              <Copy size={16} aria-hidden />
              {copied ? 'Copied' : 'Copy questions'}
            </button>
            <Source source={questions.source} model={questions.model} reason={questions.reason} seconds={seconds(questions.durationMs)} />
          </div>
        )}
      </section>
    </div>
  )
}
