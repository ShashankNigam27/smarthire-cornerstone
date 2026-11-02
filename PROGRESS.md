# SmartHire — Project Log

Status as of 2026-09-24: the 5-step demo path plus shortlisting, candidate detail, analytics and a blind-screening check are built and working end to end on MongoDB Atlas.
Confirmed working by the project owner on the live site.

## 1. What the product does

A recruiter signs up, posts a job, uploads PDF resumes, and gets a ranked list of candidates.
Each candidate shows a match score, the required skills found and missing, and education and
experience lines pulled from the resume.

## 2. Architecture

```
React (Vite) :5173  ->  Express API + MongoDB Atlas :4000  ->  FastAPI ML service :8000
```

| Layer | Folder | Tech |
|---|---|---|
| Frontend | `src/` | React, TypeScript, Tailwind v4, React Router, lucide-react |
| API | `server/` | Node, Express, Mongoose, JWT, bcryptjs, multer |
| ML service | `ml-service/` | FastAPI, PyMuPDF, spaCy (blank English + PhraseMatcher), scikit-learn |
| Data | MongoDB Atlas, database `smarthire` | collections `users`, `jobs`, `resumes`, `scores` |

## 3. What was built

### Frontend (5 required screens plus landing)
- Landing, Login/Signup, Jobs dashboard, Create Job, Resume Upload, Ranking.
- Ranking page: table ordered by score with shortlist/reject buttons, decision filters, a blind-screening check card and a link to each candidate's detail page. Polls every 2 seconds while resumes are processing.
- Auth: token in `localStorage`, session restored on refresh, protected routes.
- Blind screening option per job, chosen on the Create Job screen.
- Design system: navy `#1F2937`, gold `#B8860B`, Newsreader italic (headings only) plus IBM Plex Sans (body and UI), self-hosted; 24 px card/table padding, 8 px title-to-lead, 32 px header-to-content, 24 px between stacked blocks; fixed type scale
  (12/14/16/20/28/36), one 8px radius, hairline borders, one barely-there shadow, 180ms ease-out transitions.
  All defined once in `src/index.css`. Tailwind defaults are reset so off-system colors cannot leak in.
- Gold text on white fails contrast, so gold buttons use navy text and gold text uses a darker `#8A6408`.
- Reduced-motion respected; visible focus rings; 44px minimum control height.

### API (`server/src/`)
- `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`
- `POST /jobs`, `GET /jobs`, `GET /jobs/:id`
- `POST /jobs/:id/resumes` — PDF or Word (.docx), 10 MB each, up to 200 files per request; stored on disk in `server/uploads/`. Returns the new resume ids in file order.
- `GET /jobs/:id/resumes?ids=&parseStatus=` — parse status per resume (no file names), used for live upload progress
- `POST /jobs/extract-requirements` — suggests skills, minimum experience and minimum education from a pasted job description
- `GET /jobs/:id/ranking`
- Recruiters only see and touch their own jobs. Passwords hashed with bcrypt; JWT expires in 7 days.
- Background queue (2 at a time) sends each resume to the ML service, saves parsed fields and a score,
  marks failures with a readable reason, and re-queues unfinished resumes after a restart.
- Blind screening is enforced on the server: names become "Candidate #N" and filenames are hidden.
- `server/src/env.js` loads `server/.env` regardless of which folder the server is started from.

### ML service (`ml-service/`)
1. Text extraction (`parsing.py`): the file type is decided from its first bytes, not its name. PyMuPDF reads PDFs;
   python-docx reads Word files (header, paragraphs and tables, in order). If a PDF has almost no text it is treated
   as a scan and read with RapidOCR (PaddleOCR models on ONNX, no GPU), at 300 DPI, up to 6 pages, with spacing repair.
   OCR confidence is stored and low confidence is flagged "Check parsing". Unreadable files fail with a clear reason.
   The same module extracts contact details (email, phone, LinkedIn/GitHub), dated experience entries (title, company,
   dates, months; overlapping roles are merged so total years are not double counted), education entries (degree,
   level, field, institution, year) and certifications.
   `jd_parser.py` reads a pasted job description for skills, minimum years and minimum education.
2. spaCy `PhraseMatcher` matches a gazetteer of 100 skills with 90 aliases (`skills.py`).
   Each job's required skills are matched against the resume, including aliases.
   `skill_score = matched / required`.
3. scikit-learn TF-IDF (1-2 grams) cosine between job description and resume, rescaled so a cosine of
   0.40 counts as 100 (`TEXT_SIM_FULL`).
4. `overall = weighted mean of skill and text scores`, default 60% / 40%, adjustable per job.
5. Regex extraction for candidate name, education lines and experience (year-range) lines.
6. A one-sentence explanation per candidate, for example "Matches 6 of 7 required skills; missing Power BI."

### Demo data (`sample-data/`)
Seven generated PDF resumes plus `job_description.txt` for a Senior Data Analyst role.
Scores on the required skills Python, SQL, Power BI, Airflow, Docker, Statistics, A/B Testing:

| Candidate | Score | Skills matched |
|---|---|---|
| James Whitfield | 74 | 6/7 |
| Grace Lindqvist | 67 | 6/7 |
| Robert Hahn | 63 | 5/7 |
| Priya Ramaswamy | 60 | 5/7 |
| Sofia Alvarez | 47 | 4/7 |
| Elena Vasquez | 30 | 2/7 |
| Tom Bradley | 2 | 0/7 |

## 3b. Added in the second pass

- **Shortlist / reject:** `PATCH /scores/:id/status`, optimistic buttons on every ranking row, toast, filter tabs with counts. Clicking an active button clears it back to unreviewed.
- **Candidate detail page:** `/jobs/:id/candidates/:resumeId`, refreshable, full breakdown plus the same actions.
- **Jobs dashboard stats:** total jobs, resumes processed, average score, all computed by aggregation over the real collections.
- **Empty states:** zero jobs, zero resumes, and too-few-scored-resumes for charts.
- **Analytics:** `GET /jobs/:id/analytics` (MongoDB `$bucket` and `$group` aggregations), Recharts charts for pipeline funnel, score distribution and required-skills frequency. Charts need at least 3 scored resumes.
- **Blind screening check:** `GET /jobs/:id/fairness-score`. The ML service now really redacts name, email and phone from the scoring text in blind mode and verifies removal; the real filename is never sent. The card reports detected vs removed fields.
- **Scoring weights:** already wired from the Create Job slider to the ML service; verified with a job at 100% skills, where overall equals the skills percentage. The server now validates and normalises weights.
- **Bugs found and fixed:** (1) the ranking page could get stuck on an empty state because a resume was marked parsed before its score was saved; the score is now saved first. (2) A session check failure on a network error logged users out; the token is now cleared only on a 401. (3) A scripted edit wrote backspace characters into a regex, so name redaction silently did nothing while the check reported success; fixed, and the check now uses an independent pattern.
- **View resume (eye column):** `GET /resumes/:id/file` streams the uploaded PDF to its recruiter only. The ranking has an eye button per row and the detail page has a "View resume" button, opening an in-page viewer (no popups). In blind jobs the PDF is locked, in the UI and on the server (403), until that candidate is shortlisted, because the file itself shows the name.
- **Job description and live weights:** the ranking page shows the job description and a weights slider; moving it re-ranks candidates instantly in the browser and saves via `PATCH /jobs/:id/weights`, which recomputes every candidate's total from the stored skills and text scores (no ML re-run). The Jobs list shows each job's weights and a collapsible description. Scores are updated before the job so a failed save cannot leave them disagreeing.
- **Why column:** a question-mark button between Decision and Details opens a tooltip (hover, keyboard focus, or tap; Escape closes) with the explanation sentence, the weighted arithmetic using the job's current weights, and the skills the candidate has and lacks. It is rendered outside the table so the table's horizontal scroll cannot clip it.
- **Export:** "Export CSV" / "Export shortlist" downloads exactly the rows currently shown (respecting decision tab, search, skill filter and sort). Cells that could run as spreadsheet formulas are neutralised. Blind jobs export masked names.
- **Edit and delete:** `PUT /jobs/:id` edits title, description, required skills and blind setting; changing description, skills or blind re-scores every resume in place (decisions kept). `DELETE /jobs/:id` and `DELETE /resumes/:id` remove records, scores and the uploaded files, behind an in-page confirmation. Unreadable files can be removed from the ranking page.
- **Compare:** tick 2-3 candidates in the ranking, open `/jobs/:id/compare?ids=...` (shareable URL) for a side-by-side of scores, a required-skills matrix, education, experience, resume view and decisions.
- **Search, filter, sort:** name/skill search (filenames excluded in blind mode), "has skill" filter, four sort orders, and "show 20 more" for long lists.
- **Bug found and fixed while testing:** education extraction treated any long sentence containing "PhD" as a degree; a degree line must now name a school or year or be short.
- **Roles and admin (FR1):** roles are `recruiter` and `admin` (the unused `candidate` role was removed) with an `isActive` flag. Signup always creates recruiters; admins come from `npm run create-admin`. Admin-only API `GET /admin/users` and `PATCH /admin/users/:id` (only role and isActive are editable; self-changes are refused), a `requireRole` middleware, deactivation that kills tokens at once, and an admin Users page with confirmations. The header and landing page change by role; admins are redirected away from job pages.
- **Audit and admin (FR9):** an append-only `AuditLog` model (updates and deletes are rejected), a `logAudit` helper, and entries for scoring runs (inputs, weights, scores, trigger, duration), failures, job and resume changes, weight changes, decisions with identity-reveal flag, resume views, signups and admin actions. Blind jobs never store names or file names. `GET /admin/audit-logs` (filters, pagination, 100 max page size) and `GET /admin/stats` (users, jobs, resumes, scores, scoring time, failure rate, 14-day activity, top recruiters). New admin pages: Overview (`/admin`) and Audit log (`/admin/audit`).
- **No mock data:** nothing is seeded or hardcoded; all test data was created through the signup, job form and upload screens.

## 4. Verification done

- Frontend type-checks with no errors (`tsc -b`).
- API tested with curl: signup, duplicate-email rejection, wrong-password rejection, unauthenticated
  rejection, non-PDF rejection, job creation, 7-file upload, ranking order, blind-screening masking.
- UI checked in the browser: signup, empty states, create-job form, upload through the real file input, ranking, shortlist/reject (persisted across reload), candidate detail, jobs stats, analytics with 7, 2 and 0 resumes, blind-screening card with blind on and off.
- Second pass data was created only through those screens. Distribution counts (1, 1, 2, 3, 0) sum to the 7 scored resumes and match the ranking.
- ML redaction checked directly: in blind mode name, email and phone are absent from the scoring text and year ranges are kept; in normal mode nothing is redacted or claimed as excluded.
- Atlas connection confirmed by the owner; the site works end to end on the real database.

## 5. Decisions and why

- Kept the earlier React skeleton (routing, layout, upload flow) and rebuilt only the look to match the new design brief.
- Stitch was not connected in this environment, so screens were hand-built to the design tokens.
- Python 3.11 venv for the ML service, because system Python 3.14 has no spaCy or PyMuPDF wheels.
- spaCy blank English pipeline with PhraseMatcher, so no model download is needed.
- Removed the earlier mock leaderboard, Recharts and seeded data in favour of the real API.
- `GET /auth/me` was added beyond the listed API surface, to restore a session on refresh.

## 6. Known limitations

- Scanned PDFs are read with OCR, which can misread text. Only the first 6 pages are read, and the resume shows a "Scanned" badge and, when confidence is low, "Check parsing".
- Experience is total years, not years in a relevant field, so an unrelated long career still earns experience points. The SBERT band constants (`SEMANTIC_LOW`/`SEMANTIC_HIGH`) were chosen from measurements on the sample resumes, not trained; the evaluation set should re-tune them. SBERT needs about 700 MB of extra packages (PyTorch and transformers) and a one-time ~90 MB model download.
- Experience years come from dated roles; when none can be parsed the resume's own "N years" statement is used and labelled as such. Only Word .docx is supported, not legacy .doc.
- Skill matching uses a fixed gazetteer, so a skill outside it counts only if it is in the job's required list.
- TF-IDF similarity is lexical, not semantic, and its rescaling constant is a chosen value, not a trained one.
- Name, education and experience extraction is regex-based and can miss unusual resume layouts.
- Blind mode hides names, contact details, filenames, gender-coded terms, age indicators and school names (and reports an embedded photo), but not employers, graduation years, other people's names, nationality or marital status. Redaction is pattern-based and can miss unusual wording; a photo inside a scanned page cannot be detected.
- Uploaded files stay on local disk (`server/uploads/`), so they do not persist across machines.
- No production hardening, by design for the demo. Automated tests exist (see section 9), but there is no labelled accuracy set yet and no usability test.

## 7a. Build order for what remains

UI pass: recruiters have two new header tabs. "How it works" is an illustrated explainer (journey, upload pipeline, architecture diagram, four-part score with a live weights playground, SBERT with measured examples and a similarity scale, parameters, technology, fairness and limits). "Developer" is a profile page driven by `src/content/developer.ts` (filled from the developer's résumé on 2026-11-02; the phone number is left out on purpose). There is one shared loading indicator (four dots trading places) and one soft page/card entrance animation; the header was reworked to two rows on phones; the spacing grid gained a 64 px section break.

FR4 is complete: the score is now four parts (skills, experience, education, text similarity) with per-job weights (default 40/25/15/20) and four live sliders that always add up to 100%. Text similarity blends TF-IDF (40%) with SBERT `all-MiniLM-L6-v2` meaning (60%) in `ml-service/semantic.py`, with a clean keyword-only fallback if the model is unavailable. `server/src/scoring.js` holds the formula once; weights and minimum experience/education edits recompute totals instantly without the ML service; older scores are backfilled at startup without changing any total. The detail page shows a stacked bar of each part's contribution (FR6's breakdown). Audit entries record every part, its share and the keyword/meaning split.

FR7 is complete: `ml-service/redaction.py` removes name, email, phone, gender-coded terms, age indicators and school names from the scoring text (photo is detected and reported), verifies each removal, and the API hides school names in blind jobs until shortlisting. Checked with the PRD's name-swap test: identical resumes with swapped names and gendered words score the same in blind mode.

Done in the quick pass: FR5 filters (score range, experience range, minimum education), FR6 gap sentence ("0.8 years short of the 6 years experience requirement"), FR8 PDF export (client-side, jsPDF), and FR7's audit-logging of the identity reveal (it was already recorded as `identityRevealed` on `candidate_status_changed`).

1. FR5 server-side pagination: **built** (2026-11-02), see section 11.
2. Testing and evaluation (labelled set, Precision@K, Spearman, NDCG, name-swap bias test), retries, Docker and deployment.
3. **AI explanation: built** (see section 10). Local Qwen 2.5 3B through Ollama.

## 7. Not built (future work to mention verbally)

Resume Doctor, talent re-discovery, active-learning feedback loop, token refresh, deployment and Docker. (The AI explanation and interview questions, CSV export and the admin role are built.)

## 9. Automated tests and performance (Milestone 4)

Four suites, described in `tests/README.md`: ML service (pytest, 67 tests), API (node:test, 62 tests: the formula plus the whole API against an in-memory database and the real ML service), front end (vitest, 33 tests) and a performance benchmark (`tests/performance/`, results in `tests/performance/RESULTS.md`). `npm run test:all` runs the first three. The test data is the 75 synthetic résumés in `uploads/` plus a seeded generator for the 100-résumé benchmark.

Defects found by writing the tests, and fixed:
- Date ranges lost a month at the end ("Jan 2020 - Dec 2024" counted 4.9 years, so a candidate with exactly the required years did not get full experience marks). A stated end month, and the current month for "Present", now count in full.
- "6 years of hands-on experience" was not recognised as a stated experience (hyphenated word).
- A two-word lowercase line such as "Experienced engineer" could be taken as the candidate's name; names must now be capitalised.
- Skills listed under "Nice to have" (a heading with bullets, or "is a plus") were extracted as required skills; they are now left out.
- In a blind job, shortlisting revealed the candidate's contact details, résumé file and school, but the list still showed "Candidate #n"; it now reveals the name and file name too, matching the audit entry "identity revealed".
- Found in the first usability session (tester "shreya", 2026-10-31): the login and signup forms accepted any text as an email (native validation was off and the server only checked it was not empty); both now require a valid email, with a message. The export buttons exported everything shown, which surprised a tester who had ticked a few candidates for Compare; the page now says what will be exported and points to the Shortlisted tab.
- Found by the parsing-accuracy check (`tests/evaluation/`): a line that wraps inside the document broke two things, a skill split over two lines ("Data" / "Visualization") was not found and a degree line wrapped before its year lost the graduation year. The parser now joins wrapped lines (skills, job descriptions, education lines). First run before the fix: 98.5% of 200 fields on the 25 Job4 résumés; after: 100%, which is a regression check, not an accuracy estimate (same résumés that exposed the faults).
- Earlier: single-word names and B.Des-style degrees (B.Arch, B.Pharm, LLB and their master's forms) were not read.

## 10. AI explanation and interview questions (built 2026-11-02)

The question mark beside each candidate (and a card on the candidate page) writes a short explanation of the score with a Strong, Possible or Weak fit label, and a **Generate questions** button writes interview questions. Both use **Qwen 2.5 3B** through **Ollama**, running on the same computer, so no résumé data leaves it. Code: `server/src/llm.js` (the model connection), `aiInsight.js` (facts, fit rule, fallback text, question seeds, fact checks), `aiRoutes.js` (endpoints, saved answers, rate limit, audit), and `src/components/AiInsight.tsx` with the dialog in `WhyTip` (`src/components/ui.tsx`).

Design decisions, and why:
- **Facts only.** The model is given scores, counts and skill lists, never a name, contact detail, school, employer or résumé text. A test records everything the model is sent and checks that no identity appears, in normal and blind jobs.
- **The fit label, and the strengths and concerns listed under the summary, come from rules**, not the model, so they are repeatable and right. The model writes only the short opening summary (joined from rule-written phrases) and, separately, rewrites rule-written interview-question seeds.
- **Why the model does not write the whole explanation.** The first design let the 3B model write the summary, strengths and concerns. On the real model every answer failed the checks, and what it did write had reasoning errors with correct numbers ("below the 2 years required" for 4.4 years, "above average" for a score of 50). A fact check on numbers and skill names cannot see that, so the design was changed: rules own the content, the model only phrases it.
- **Every answer is checked** (numbers and skills must be in the facts; no personal attributes; no other fit label; tone matches the verdict; no claim that contradicts the numbers, such as "short on experience" when the years meet the minimum, "all skills" when some are missing, or "lacks 2 years" when the gap is 0.6; question format). A rejected answer gets one retry, then the plain fallback. A fallback is never saved, so the next click uses the model once it is back.
- **Without a model** the same facts give a plain summary and rule-based questions, so the feature never errors. `LLM_PROVIDER=off` forces this; a hosted model would be another branch in `llm.js`.
- Answers are saved on the score with a hash of the facts and reused until the scores change; each generation is audit-logged without the text; 20 requests a minute per person.

Tests: 17 unit tests for the logic (`server/tests/ai.test.mjs`) and 15 integration tests with a stand-in model (`ai.integration.test.mjs`); all suites together are now 200 tests (72 scoring service, 95 API, 33 front end).

Measured with the real model (Qwen 2.5 3B on the GTX 1650 Max-Q, 100% GPU; 25 Job4 candidates; `tests/evaluation/LLM_RESULTS.md`, `node tests/evaluation/llm_check.mjs`): explanations take 2.2 s on average (95th percentile 3.2 s) and questions 7.1 s (8.6 s). All 25 explanations and all 25 question sets passed the checks and were used as written; 18 of 25 explanations passed on the first try and 7 needed the retry. The first call after the model is idle takes much longer while it loads (85 s the very first time, 2 GB read from disk). The checks only guarantee that no rule is broken: the wording is plainer than a hosted model's, and a few summaries order good and bad news awkwardly. Checked in a browser: the dialog, the loading state, both buttons, Escape and focus return.

## 11. Server-side pagination (FR5, built 2026-11-02)

The ranking endpoint now filters, sorts and pages on the server, and the ranking page asks for one page of 20 at a time (Previous, Next, "Showing 21–30 of 30"). Code: `server/src/rankingQuery.js` (query parsing, filtering, sorting, paging, tab counts; pure and unit-tested), the ranking route in `server/src/routes.js`, `useRanking` and `src/pages/Ranking.tsx`. Full option list in the README.

Decisions, and why:
- **No `limit` means no paging**, so compare, exports and older callers behave exactly as before. The original 44 API tests pass unchanged.
- **Rank is the place in the whole job**, not in the filtered list, as it always was.
- **Blind jobs:** the search and the name sort use the masked names, so neither can leak a real name. A test uploads a known candidate into a blind job and shows the name is unsearchable until shortlisting.
- **Exports cover every match**, not the visible page: the export buttons ask the server for all matches. Compare and the candidate page load only the candidates they show (`ids`), so the candidate at rank 28 opens without loading the list.
- **Typing is debounced** (one request per pause), a stale answer is ignored, and a page number is forgotten whenever a filter changes, so clearing filters returns to page 1.
- **Honest limit:** the database read for filtering and sorting still covers the light fields of every candidate in the job (the résumé text is not read), so very large jobs would eventually want database-side paging with an aggregation. For hundreds of candidates per job it is fast: the ranking of 100 candidates was read in about 17 ms in the benchmark.
- **One behaviour changed:** with paging, the weight sliders move at once but the new order arrives from the server about half a second after you stop moving them, instead of re-ordering live while dragging.

Tests: 14 unit tests for the query logic and 18 integration tests that cross-check every filter, sort and page against the same data computed independently from the full list. All suites together are now 232 tests (72 scoring service, 127 API, 33 front end).

## 8. How to run

See `README.md`. Three terminals: ML service (`:8000`), API (`server/`, `npm start`), frontend (`npm run dev`).
Put the Atlas connection string in `server/.env` as `MONGODB_URI`. Never commit `.env`.
