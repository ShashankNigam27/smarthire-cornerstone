# SmartHire: what changed and how to test it

Baseline for "before": the version you confirmed as working when you asked for the project log. That version had signup/login, jobs, PDF upload, TF-IDF plus skills scoring, ranking, shortlist/reject, candidate detail, analytics, a basic blind-screening check and weights chosen at job creation. Everything below it in the table is new.

## Before and now

| Area | Before | Now |
|---|---|---|
| Roles | Recruiter only | Recruiter and Admin (FR1). Admins come from `npm run create-admin`. |
| Job fields | Title, description, skills, weights, blind toggle | Adds department, minimum experience, minimum education, education details, and "Extract requirements from description" (FR2). |
| Job editing | None | Edit and delete jobs. Editing the description, skills or blind setting re-scores everything and keeps decisions. |
| Upload | PDF only, 50 files | PDF and Word (.docx), up to 200 files, scanned PDFs read with OCR, live per-file progress (FR3). |
| Parsed data | Name, education lines, year ranges | Contact details, dated experience with total years, structured education, certifications, parse warnings (FR3). |
| Ranking | Table, decision tabs | Adds search, skill filter, sort, score/experience/education filters, "show more", compare up to 3, CSV and PDF export (FR5, FR8). |
| Scoring | Skills 60% + text similarity 40% (keywords only) | Four parts: skills, experience, education, text similarity, default 40/25/15/20. Text similarity is 40% keywords + 60% meaning (SBERT AI model) (FR4). |
| Explanation | None | "Why" tooltip with the four-part arithmetic and a requirement-gap sentence, plus a stacked score bar on the detail page (FR6). |
| Weights | Chosen once at creation | Four sliders that always add up to 100%, at creation and live on the ranking page; the ranking re-orders instantly and saves. |
| Requirement edits | Not applicable | Changing the minimum experience or education recomputes every total at once (no re-scoring needed). |
| Résumé file | Not viewable | Eye button, in-page viewer (Word files download). Locked in blind jobs until shortlisted. |
| Blind screening | Name, email, phone, file name | Also gender-coded terms, age details, school names, photo detection. School names stay hidden in the UI until shortlisting (FR7). |
| Audit and admin | None | Immutable audit log, admin overview stats, user management (FR9). |

Not built yet: retries, Docker, deployment, and a labelled evaluation set from several reviewers. (Server-side pagination and the AI explanation are built; see PROGRESS.md sections 10 and 11.)

## Before you start

1. Restart all three: ML service (`:8000`), API (`:4000`), frontend (`:5173`). The ML service has new modules and now needs `sentence-transformers` (already installed in `ml-service/.venv`; for a fresh setup run `pip install -r requirements.txt`).
2. After the API restarts, résumés in your existing **blind** jobs are re-scored once (their decisions are kept). You will see "refresh" entries in the audit log. Existing scores also get their experience and education parts filled in; no total changes, because older jobs keep experience and education at 0%.
3. The first scanned PDF is slower (OCR loads on first use). The AI language model loads when the ML service starts (a few seconds, or a one-time ~90 MB download on the very first run); résumés uploaded meanwhile wait for it. Check `http://localhost:8000/health` for `"semantic": "ready"`.
4. Test files: `sample-data/*.pdf` (8 résumés and `job_description.txt`) and `sample-data/formats/` (Word file, scanned PDF, and a Word résumé full of identity details).

## 1. Job requirements (FR2)

1. New job. Title "Senior Data Analyst", department "Analytics", paste `sample-data/job_description.txt`.
2. Click **Extract requirements from description**.
   Expect: skills Python, SQL, Power BI, Airflow, Docker, Statistics, A/B Testing; 4+ years; Bachelor's; a note saying what was found.
3. Edit anything, create the job. The Jobs page shows "Requires: Analytics · 4+ years of experience · Bachelor's degree or higher".
4. Ranking page: the job panel lists Department, Experience, Education.
5. Edge cases: a description under 20 characters disables the button; ML service stopped gives a friendly "enter by hand" message.

## 2. Upload and parsing (FR3)

1. Upload all 8 PDFs plus the three files in `sample-data/formats/`.
   Expect: per-file status (Waiting, Reading, Done), a progress bar, "scanned, read with OCR" on `Grace_Lindqvist_Scan.pdf`, and a "View ranking" button.
2. Also try a `.txt` file (refused in the list) and a renamed junk file as `.pdf` (shows Failed with a reason).
3. Ranking: Grace's scan has a "Scanned" badge, James's Word file a "Word" badge. Open Grace's detail: contact `grace.l@example.com`, two roles, PhD, "How this resume was read" note.
4. Open James's Word résumé: certification "AWS Certified Cloud Practitioner" (no "Certifications |" prefix).
5. Detail pages show "Against the job's requirements" with ✓ or ✕ for experience and education.

## 3. Ranking tools (FR5, FR8)

1. Filters: set score min 50, then experience min 8, then Education "Master's or higher". The count line ("Showing N of M") and rows change; Clear filters resets.
2. Search by name, "Has skill" filter, the four sort orders.
3. Hover or click the question mark on a row. Expect the sentence, the four-part arithmetic (skills, experience, education, text, each score x weight, adding to the total), the keyword/meaning split for text similarity, Has/Missing skills, and the requirement gap ("0.8 years short of the 6 years experience requirement…").
4. Export CSV and Export PDF with a filter active. The PDF should contain only the visible rows; an Email column appears only when contacts are visible.
5. Tick 3 candidates, Compare. Experience, education, certifications, contact and requirement checks appear per column.

## 3b. The four-part score (FR4)

1. New job: set minimum experience 6 years and Master's. The four sliders (Skills 40, Experience 25, Education 15, Text 20) add up to 100; drag one and the others adjust. With no minimum set, a slider says "no minimum set, not counted".
2. Upload the PDFs and `sample-data/formats/` files. On a detail page, check the stacked bar and the four score rows add up to the total, and that "Text similarity" says "40% keywords … 60% meaning".
3. Check the maths by hand for one candidate: experience = min(years / 6, 1) x 100 (5.2 years gives 87); education: bachelor's against master's gives 67, meeting it gives 100, no degree gives 0.
4. Tom Bradley (no analytics background) should have the lowest text score, but still earns experience points for his years. That is the PRD formula: experience is total years, not relevant years.
5. Edit the job's minimum experience from 6 to 12: totals change immediately and no "re-scoring" banner appears; shortlist decisions stay. Remove the minimum entirely: experience disappears from the breakdown and its weight is shared among the others.
6. Put all the weight on Experience in a job with no minimum experience: refused with an explanation.
7. In the audit log, a "Score computed" entry lists every part with its weight; "Weights changed" shows the old and new four weights.
8. Stop the ML service's language model by starting it with `SBERT_ENABLED=0` (PowerShell: `$env:SBERT_ENABLED=0`). New résumés still score, with "keyword matching only" shown on the detail page and in the tooltip.

## 4. Weights and editing

1. Drag the live weight sliders: ranks change at once; reload the page and the weights persist.
2. Edit the job, change a skill, save: everything re-scores, shortlist decisions stay.
3. Delete a résumé and a job; both ask for confirmation, and the uploaded files are removed from `server/uploads/`.

## 5. Blind screening (FR7)

1. New job with **Blind screening** ticked, upload `sample-data/formats/Priya_Ramanathan_Resume.docx` plus one or two PDFs.
2. Ranking: names are "Candidate #N". The Priya detail page shows education as "accredited institution", job titles intact, contact "Hidden by blind screening", resume button locked.
3. The fairness card shows each field (Name, Email, Phone, Filename, Photo, Gender terms, Age details, School names) with "x of x" and 100%.
4. Shortlist Priya: her schools, contact and résumé view are revealed; other candidates stay masked. As admin, the audit log shows the decision with the identity-reveal flag.
5. Name-swap check: upload two copies of one résumé with only the name and he/she changed; blind-mode scores should be equal.
6. Turn blind on for an existing normal job: it re-scores and schools become masked.

## 6. Admin and audit (FR1, FR9)

1. Create an admin: set `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` and run `npm run create-admin` in `server/`.
2. Admin lands on `/admin`: users, jobs, résumés, scores, scoring time, failure rate, 14-day chart.
3. Users: change a role, deactivate a recruiter (their session stops working immediately). You cannot change your own account.
4. Audit log: filter by action and date; entries for scoring runs (weights, scores, trigger), decisions, uploads, edits. In blind jobs no names or file names appear.

## 7. How it works, Developer, loader and animations

1. Log in as a recruiter. The header now has **Jobs · How it works · Developer**. On a phone the logo and links sit on two rows.
2. **How it works:** scroll through the eight sections (the chips at the top jump to each). Check the nine-step upload timeline, the architecture diagram (dashes move along the arrows), and the four score cards.
3. In "Try the weights", drag a slider (the four always total 100%) and untick "minimum experience": the total re-computes and the experience weight is shared among the other parts. With the default weights the example candidate's total is 77.
4. In the SBERT section check the two keyword-versus-meaning examples, the six model steps, and the similarity scale (unrelated résumés near 0.23, analyst résumés 0.63 to 0.74).
5. **Developer:** shows seeded placeholder content (name, skills, the SmartHire project). Education, experience and contact links read "To be added" until `src/content/developer.ts` is filled from the résumé.
6. **Loader:** every page that waits for data shows four dots (navy and gold) trading places around a square. Slow the network in the browser tools to see it on the ranking or jobs page.
7. **Animations:** pages fade in and cards rise slightly, one after another. Long pages reveal sections as you scroll. With the system's "reduce motion" setting on, nothing moves.

## 8. Landing page

1. Log out and open `/`. The headline is a large centred three-liner: roman navy text with an italic gold phrase ("See the reasoning"). It shrinks to 44 px on a phone and nothing overflows.
2. The middle line is "selected" like a person dragging a mouse: a solid caret blinks at the start, the highlight sweeps along the text character by character (slower at the ends, quicker in the middle, with the odd pause at a word), holds, is clicked away, and the caret returns to the start. Every loop is randomised (about 2.5 to 4.5 seconds each), so no two are identical. With "reduce motion" it just shows selected, with no caret. Below the headline: one paragraph, the call to action, and an "Example" card showing a score split into its four parts (labelled as an illustration, not real data).
3. Further down: four pillars, three steps, a checklist of what you see per candidate, and a closing call to action. Everything fades up as you scroll.
4. Logged in as a recruiter, the call to action reads "Go to your jobs" and a "See how it works" link appears.

## Known limits to expect

- OCR can misread text (a "Check parsing" badge appears when confidence is low); only the first 6 pages of a scan are read.
- Only `.docx`, not old `.doc`.
- Redaction is pattern-based. Employers, graduation years and other people's names stay visible; a photo inside a scan can't be detected. The fairness card is a process indicator, not a bias audit.
- PDF export prints non-Latin characters as "?".

## Automated tests

Besides the manual walkthrough above, `npm run test:all` runs the automated suites (ML service, API with the real pipeline, front end). `node tests/performance/benchmark.mjs` measures speed against the PRD targets. See `tests/README.md`.
