// The one place that talks to a language model. Today that is Ollama running on this computer; a hosted model would be another
// branch here and nothing else would change. When no model is reachable every caller falls back to plain text built from the facts.
//
// Settings (server/.env, all optional):
//   LLM_PROVIDER   ollama (default) or off
//   OLLAMA_URL     http://127.0.0.1:11434
//   OLLAMA_MODEL   qwen2.5:3b
//   LLM_TIMEOUT_MS 60000

export class LlmUnavailable extends Error {}

export function llmConfig() {
  return {
    provider: (process.env.LLM_PROVIDER || 'ollama').toLowerCase(),
    url: (process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, ''),
    model: process.env.OLLAMA_MODEL || 'qwen2.5:3b',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS) || 60_000,
  }
}

// Is a model ready to answer? Quick (1.5 s), used by the status line and the demo checklist.
export async function llmStatus() {
  const c = llmConfig()
  if (c.provider === 'off') return { provider: 'off', model: null, ready: false, reason: 'The AI model is switched off (LLM_PROVIDER=off).' }
  try {
    const res = await fetch(`${c.url}/api/tags`, { signal: AbortSignal.timeout(1500) })
    if (!res.ok) return { provider: c.provider, model: c.model, ready: false, reason: `Ollama answered with status ${res.status}.` }
    const names = ((await res.json()).models ?? []).map((m) => m.name)
    const installed = names.some((n) => n === c.model || n === `${c.model}:latest`)
    return installed
      ? { provider: c.provider, model: c.model, ready: true }
      : { provider: c.provider, model: c.model, ready: false, reason: `The model ${c.model} is not installed. Run: ollama pull ${c.model}` }
  } catch {
    return { provider: c.provider, model: c.model, ready: false, reason: 'Ollama is not running on this computer.' }
  }
}

// Asks the model for JSON that matches `schema`. Resolves { data, ms, model }; rejects with LlmUnavailable when there is no model
// to ask or it does not answer in time, and with a plain Error when it answers with something that is not JSON.
export async function generateJson({ system, user, schema, maxTokens = 450 }) {
  const c = llmConfig()
  if (c.provider === 'off') throw new LlmUnavailable('The AI model is switched off.')
  const started = Date.now()
  let res
  try {
    res = await fetch(`${c.url}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: c.model,
        stream: false,
        format: schema,
        keep_alive: '30m',
        // A low temperature and a fixed seed keep the wording steady between runs.
        options: { temperature: 0.2, seed: 7, num_ctx: 2048, num_predict: maxTokens },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(c.timeoutMs),
    })
  } catch (err) {
    throw new LlmUnavailable(err?.name === 'TimeoutError' ? 'The AI model took too long to answer.' : 'Ollama is not running on this computer.')
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new LlmUnavailable(res.status === 404 ? `The model ${c.model} is not installed.` : `Ollama returned status ${res.status}. ${body.slice(0, 120)}`)
  }
  const body = await res.json()
  try {
    return { data: JSON.parse(body.message?.content ?? ''), ms: Date.now() - started, model: c.model }
  } catch {
    throw new Error('The model did not return valid JSON.')
  }
}
