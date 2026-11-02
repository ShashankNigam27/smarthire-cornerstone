# SmartHire

Resume screening and explainable candidate ranking. Recruiters post a job, upload PDF or Word resumes (scans are read with OCR), and get a
ranked list showing matched and missing skills for each candidate.

```
React (Vite)  ->  Express API + MongoDB  ->  FastAPI service (PyMuPDF, spaCy, scikit-learn)
   :5173              :4000                              :8000
```

## Run it (three terminals)

```bash
# 1. ML service  (Python 3.11 venv already created in ml-service/.venv)
cd ml-service
.venv\Scripts\python -m uvicorn main:app --port 8000

# 2. API
cd server
npm install
npm start

# 3. Frontend
npm install
npm run dev
```

Open http://localhost:5173, create a recruiter account, and create a job. Paste
`sample-data/job_description.txt` as the description and use skills
`Python, SQL, Power BI, Airflow, Docker, Statistics, A/B Testing`, then upload the PDFs in `sample-data/`.

### Database
Set `MONGODB_URI` in `server/.env` (copy `server/.env.example`) to use MongoDB Atlas.
Without it the API starts an **in-memory MongoDB** and all data is lost when it stops.

## How scoring works

- **Text**: PyMuPDF extracts PDF text and python-docx extracts Word (.docx) text. A PDF with almost no text is treated as a scan
  and read with RapidOCR (up to 6 pages). Contact details, dated experience, education entries and certifications are parsed from it too.
- **Job requirements**: department, minimum experience and minimum education are stored with the job, and "Extract requirements"
  can fill them from a pasted description. They feed the experience and education parts of the score.
- **Skills**: spaCy `PhraseMatcher` against a skills gazetteer with aliases (`ml-service/skills.py`);
  each required skill is checked for it or its aliases. `skill_score = matched / required`.
- **Text similarity** = 0.4 x keywords + 0.6 x meaning. Keywords: scikit-learn TF-IDF (1-2 grams) cosine between the job
  description and the resume, rescaled so 0.40 counts as 100 (`TEXT_SIM_FULL`). Meaning: SBERT (`all-MiniLM-L6-v2`, CPU) embeddings
  of the resume and the job description, compared by cosine and stretched onto 0-100 (`SEMANTIC_LOW`/`SEMANTIC_HIGH` in
  `ml-service/semantic.py`, chosen from measurements, not trained). Long documents are split into chunks and averaged.
  The model downloads (about 90 MB) the first time the ML service starts; until it is ready, resumes wait. If it cannot load, or
  `SBERT_ENABLED=0`, the text score is keywords only and the resume shows that.
- **Experience** = min(years / required years, 1) x 100 (years from dated roles, merged so overlaps are not double counted).
  **Education** = tier comparison: meeting the minimum is 100, otherwise the candidate's tier as a share of the required tier
  (bachelor's against master's is 67); no degree found is 0. A part is **left out** when the job sets no minimum for it, and its
  weight is shared among the others.
- **Overall** = weighted total of the parts that apply. Default weights are 40% skills, 25% experience, 15% education, 20% text,
  editable per job with four sliders that always add up to 100% (`server/src/scoring.js` is the one place the formula lives).
  Jobs created before this keep their two weights (experience and education at 0), so their ranking does not change.
- **Recomputing**: changing weights or the minimum experience/education recomputes every total straight away from stored
  parts (no ML call); changing the description, skills or blind setting re-scores through the ML service. Decisions are kept.

Experience is total years, not years in a relevant field, so a long career in another field still earns experience points.

Not built yet: Resume Doctor and the other roadmap items.

## API

`POST /auth/signup` · `POST /auth/login` · `GET /auth/me` · `POST /jobs` · `GET /jobs` · `GET /jobs/:id` ·
`POST /jobs/extract-requirements` · `POST /jobs/:id/resumes` (up to 200 PDF/DOCX files) · `GET /jobs/:id/resumes` (parse status) · `GET /jobs/:id/ranking` (paged, filtered and sorted on the server, see below; CSV and PDF export are generated in the browser from every match) · `PATCH /scores/:id/status` ·
`GET /jobs/:id/analytics` · `GET /jobs/:id/fairness-score` · `GET /resumes/:id/file` · `PATCH /jobs/:id/weights` · `PUT /jobs/:id` · `DELETE /jobs/:id` · `DELETE /resumes/:id` · `GET /admin/users` · `PATCH /admin/users/:id` · `GET /admin/audit-logs` · `GET /admin/stats`

### Paging, filtering and sorting the ranking (FR5)

`GET /jobs/:id/ranking` filters, sorts and pages on the server (`server/src/rankingQuery.js`), so a page carries only the candidates on it. Query options, all optional:

| Option | Meaning |
|---|---|
| `page`, `limit` | Page number (default 1) and page size (1 to 100). **With no `limit` nothing is paged and every match comes back**, which compare, exports and older callers rely on. A page past the end returns the last page. |
| `sort` | `score-desc` (default), `score-asc`, `name`, `skills` (most matched skills first) |
| `status` | `all` (default), `pending`, `shortlisted`, `under_review`, `rejected` |
| `q` | Search the name, file name and skills (case-insensitive) |
| `skill` | Only candidates who have this required skill |
| `minScore`, `maxScore` | Score range, 0 to 100 |
| `minYears`, `maxYears` | Experience range; a candidate with no experience found is excluded by any bound |
| `minEdu` | `diploma`, `bachelor`, `master` or `phd`, meaning that level or higher |
| `ids` | Comma-separated résumé ids: only those candidates (used by compare and the candidate page) |

The response keeps `job`, `candidates` and `processing`, and adds `total` (matches), `page`, `pages`, `limit` and `counts` (candidates under each decision tab across the whole job). `rank` is always the place in the whole job, not in the filtered list. In a blind job the search and the name sort use the masked names ("Candidate #3"), so neither can reveal a real name; a shortlisted candidate is revealed and becomes searchable. Bad input gets a 400 with a message. Résumé text stays in the database: every candidate's light fields are read to filter and sort, and the full résumé only for the candidates on the page.

## Roles and the admin account

Two roles: **recruiter** (default for every signup) and **admin**. The signup endpoint ignores any role sent by the client,
so nobody can make themselves an admin. Admins are created from the command line, using the real database:

```bash
cd server
ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" ADMIN_PASSWORD=choose-a-password npm run create-admin
```

Running it with the email of an existing account promotes that account. There is no default admin and no password in the code.
Admins manage users at `/admin/users` (change role, deactivate, reactivate). They cannot create or view jobs.
Rules enforced by the API: only admins reach `/admin/*` (403 otherwise); an admin cannot change their own role or status;
a deactivated user's token stops working immediately and login is refused. The user is re-read from the database on every request.

## Audit log and admin overview

Every scoring run is recorded in an append-only `auditlogs` collection: which job and resume, the inputs (required skills, matched and missing),
the weights used, the sub-scores and total, why it ran (upload, job edit or restart), how long it took, and who owns the job. Other
entries cover accounts, job create/edit/delete, weight changes, uploads, resume views and deletes, candidate decisions (with a flag when a
blind candidate's identity is revealed), and admin role or status changes. Admins read it at `/admin/audit` (filter by action, user,
date and job; paginated). Rules:

- Entries cannot be changed or deleted through the app: the model rejects every update and delete. This is enforced in application code;
  protecting the collection from direct database access would need a restricted database user in Atlas.
- Entries keep a snapshot (job title, scores, weights) so they stay readable after a job or resume is deleted.
- In blind-screening jobs the log never stores candidate or file names (shown as "identity hidden").
- A weight change is one entry (old and new weights, number of totals recomputed), not one per candidate.
- If writing an entry fails, the error is logged and the user's action still completes.

`/admin` shows system-wide usage: users, jobs, resumes, scores, scoring time (average and slowest, measured from the log), failure rate,
a 14-day activity chart and the most active recruiters. Scoring-run figures start from when audit logging was added.

## Blind screening check

The card on the ranking page is a **process indicator, not a bias audit**. No protected attributes are collected.
When blind screening is on, the ML service removes from the text it scores: the detected name, email and phone,
gender-coded terms (pronouns become "they/their", titles like Mr/Ms, words like male/female/chairman, "Gender:" lines),
age indicators (date of birth, "Age: 28", "28 years old"), and school names (replaced by "accredited institution", so
degrees and years still count). The API never sends the real filename, and a photo is reported but never reaches the scorer,
which only receives text. School names are also hidden in the ranking, detail and compare pages until a candidate is
shortlisted. The card reports how many detected fields were verifiably removed.
Not covered: employers, graduation years (needed for experience), other people's names, nationality, marital status, religion,
a photo inside a scanned page, and anything the patterns miss. Redaction reduces bias; it does not remove it.
After an update, the API re-scores resumes in blind jobs that were scored before this redaction existed (non-destructively:
if the scoring service is down, their scores and decisions are kept and the refresh is retried at the next start).

## AI explanation and interview questions

The question mark beside each candidate (and a card on the candidate page) writes a short explanation of the score and a Strong, Possible or
Weak fit label. A **Generate questions** button writes interview questions for that candidate. Both use a small language model that runs on
the same computer through [Ollama](https://ollama.com): **Qwen 2.5 3B**, about 2 GB, which fits in a 4 GB graphics card and also runs on a CPU.

```bash
ollama pull qwen2.5:3b     # once; Ollama itself is a normal Windows installer
ollama list                # check it is there; Ollama runs in the background after it is installed
```

How it stays honest:

- The model gets **facts only**: scores, counts, matched and missing skills, years, education level. Never a name, contact detail, school, employer or the résumé text.
- The **fit label, and the strengths and concerns under the summary, come from rules** on those numbers (`server/src/aiInsight.js`), so they are repeatable and right. The model writes only the short opening summary, joining rule-written phrases, and rewrites rule-written interview-question seeds.
- Every answer is **checked against the facts**: a number or skill that is not in them, a personal attribute, a different fit label, or a claim that contradicts the numbers (for example "short on experience" when the years meet the minimum) gets the answer thrown away (one retry, then the fallback).
- If the model is not running, is too slow, or fails the check, the **same facts produce a plain summary and rule-based questions** ("no AI model was used" is shown). Nothing breaks.
- Answers are saved on the score and reused until the scores change; each click is logged in the audit trail (`explanation_generated`, `questions_generated`) without the text.
- A person can make 20 requests a minute (`AI_RATE_LIMIT`).

Settings in `server/.env`, all optional: `LLM_PROVIDER` (`ollama` or `off`), `OLLAMA_URL` (default `http://127.0.0.1:11434`), `OLLAMA_MODEL` (default `qwen2.5:3b`),
`LLM_TIMEOUT_MS` (default 60000). `GET /ai/status` reports whether the model is ready. After `ml-service/skills.py` changes, run
`python export_skills.py` in `ml-service/` to refresh `server/src/skillNames.json`, which the fact check uses.

## Explainer and developer pages

Recruiters get two extra tabs in the header. **How it works** (`/how-it-works`, `src/pages/HowItWorks.tsx` and `src/components/how/`)
explains the product with diagrams: the five-step journey, the nine-step upload pipeline, the architecture, the four-part score with an
interactive weights playground, the SBERT model (measured examples, a similarity scale), every parameter and the technology used. Its
numbers come from the code, so update it when a constant changes. **Developer** (`/developer`, `src/pages/Developer.tsx`) reads
`src/content/developer.ts`, which holds the developer's profile taken from their résumé (the phone number is left out on purpose, since every signed-in recruiter can see this page).

## Design tokens

All colors, fonts, the type scale, radius, shadow and transition timing live in `src/index.css`
(`@theme` block and `:root`). Navy `#1F2937`, gold `#B8860B`. Type: Newsreader (italic) for headings only, IBM Plex Sans for
everything else, both self-hosted through `@fontsource` (no external font requests). Spacing follows one 8 px grid: 24 px inside
every card and table cell, 8 px under a title, 32 px from a page header to its first block, 24 px between stacked blocks, 64 px
between page sections. Motion is one soft entrance (pages fade in, cards rise 8 px and fade in) plus one loading indicator
(`src/components/Loader.tsx`: four dots that trade places around a square). Both respect "reduce motion".
