# Tests

Four suites. None of them can touch your real database: the API tests start their own copy of the system with an in-memory MongoDB, a temporary upload folder, a seeded test admin, and ports chosen at random.

| Suite | What it covers | Run it from | Command |
|---|---|---|---|
| ML service (`ml-service/tests/`) | Reading PDF/Word, name, contact, education, experience and certification extraction, skill matching, the JD parser, blind-screening redaction and the name-swap bias check, the HTTP endpoints | `ml-service/` | `.venv\Scripts\python -m pytest` |
| API (`server/tests/`) | The four-part score formula and the AI explanation logic (unit), then the AI endpoints with a stand-in model, then the whole API against a real database and the real ML service: signup/login, roles, deactivation, job rules and ownership, upload, scoring, ranking, weights, decisions, blind screening, fairness, audit log, failure handling, ML service down | `server/` | `npm test` (`npm run test:unit` for the formula only) |
| Front end (`src/**/*.test.ts`) | Weight sliders and rebalancing, the client copy of the formula, requirement sentences, CSV export safety | project root | `npm test` |
| Performance (`tests/performance/`) | Time per résumé and for a 100-résumé batch against the PRD targets, ranking read time, weight recompute, 20 people at once | project root | `node tests/performance/benchmark.mjs` |

`npm run test:all` at the project root runs the first three one after another.

The API integration tests need the ML environment (`ml-service/.venv`). Without it, the tests that need scoring are skipped and say so; everything else still runs. The semantic (SBERT) model is switched off in the functional suites for speed and turned on in the benchmark.

## Data used

- `uploads/Job1`, `Job2`, `Job3`: 75 synthetic résumés and three job descriptions, with `uploads/ANSWER_KEY.md` giving the expected rank and score of each. The API tests use a few of them.
- `tests/performance/make_batch.py` generates 100 different synthetic résumés (seeded, so the same each time) for the benchmark.

## Latest results

See `tests/performance/RESULTS.md` (written by the benchmark).

## Regenerating the Job4 batch

`uploads/Job4/` (Data Analyst, 25 hand-written résumés) is made by `tests/data/make_job4.py`, which needs `reportlab` and `python-docx` (not app dependencies): `python tests/data/make_job4.py uploads/Job4`. `tests/data/write_job4_key.py` re-scores them with the real parser and rewrites `uploads/Job4/ANSWER_KEY.md` and `.csv`.

The usability session guide, the Google Form builder (`create_form.gs`) and a printable questionnaire are in `tests/usability/`.

## The language model

The AI explanation and interview questions are tested two ways. The automated suites use a stand-in for the model that records what it is sent (so they never need Ollama). `node tests/evaluation/llm_check.mjs` measures the real model (Ollama with Qwen 2.5 3B must be installed and running) on the 25 Job4 candidates and writes `tests/evaluation/LLM_RESULTS.md`.
