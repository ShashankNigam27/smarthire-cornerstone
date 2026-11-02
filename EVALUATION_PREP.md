# Evaluation preparation

Read top to bottom tonight (about 20 minutes), rehearse the demo once, then sleep. Every number below was measured; the source is in brackets.

## 0. What to decide and say about the AI explanation

It is **not built**. Say it plainly: "planned as future work". The AI in the project is already real and you can defend it: a pre-trained sentence-embedding model (SBERT) for the meaning match, neural OCR for scans, TF-IDF, and rules (section 5). Do not apologise for it and do not promise it.

## 1. Tonight: get the system ready (30 minutes)

**Start order** (three terminals, from the project folder):

1. Scoring service. Set the offline flag first, so slow Wi-Fi cannot delay the model: `cd ml-service`, then `$env:HF_HUB_OFFLINE=1` (PowerShell), then `.venv\Scripts\python -m uvicorn main:app --port 8000`. Wait about 10 seconds.
2. API: `cd server`, then `npm start`. It should print that it connected to MongoDB.
3. Website: `npm run dev`, then open `http://localhost:5173`.

Restart all three tonight. The parser, ranking and signup fixes only take effect after a restart.

**The database is the main risk.** Your data is on MongoDB Atlas, which only accepts connections from allowed IP addresses, and the venue's Wi-Fi will have a different address.
- In Atlas, open **Network Access** and add **Allow access from anywhere (0.0.0.0/0)** for tomorrow. Remove it afterwards.
- Test it tonight from your phone's hotspot, not from home Wi-Fi.
- **Fallback if Atlas is unreachable:** delete the `MONGODB_URI` line in `server/.env` and restart the API. The app then uses a temporary in-memory database: everything works except the admin account (so skip the admin part of the demo), and data is lost on restart.

**Prepare the demo data:**
- Create a recruiter account, and note the admin login you already have.
- Create a job "Data Analyst" from `uploads/Job4/Job4_Data_Analyst_JD.txt` and upload all 25 résumés from `uploads/Job4`, so a finished ranking is already waiting.
- Leave a second, empty job ready for the live upload of 5 résumés (live uploading is quick: 25 résumés take about 5 seconds).
- Run `npm run test:all` once. About 40 seconds, 168 tests should pass. You can show this on screen.

**On the day:** plug in the laptop, turn off sleep, close other programs, set browser zoom so the room can read it, keep this file, the test report and `uploads/Job4/ANSWER_KEY.md` open in other tabs.

## 2. The demo (7 to 8 minutes)

| Step | Do | Say |
|---|---|---|
| 1 | Landing page, then log in as the recruiter | "A recruiter ranks résumés and can see why." |
| 2 | Create a job: paste the description, click **Extract requirements from description** | "It reads the skills, minimum years and degree for me; I can edit them." |
| 3 | Open the Data Analyst job's finished ranking | "25 résumés, ranked in about 5 seconds. Each score has four parts." |
| 4 | Click the best candidate (Ananya Deshmukh, 96). Show the breakdown and the requirement sentence | "Skills, experience, education, text. Every point is explained." |
| 5 | Drag the experience slider up; watch the order change | "Changing weights re-ranks instantly without re-reading the résumés." |
| 6 | Open Arpit Dubey: keyword overlap 100, experience 70 | "His résumé copies the job description. The keyword figure and the low experience reveal it. I show them separately on purpose." |
| 7 | Edit the job, turn on **blind screening**, return to the ranking | "Names, contacts, schools hidden. Shortlist someone and their identity is revealed and logged." |
| 8 | Shortlist two, open **Compare**, export the PDF | "Side by side, then a report to send." |
| 9 | Log in as admin: **Overview**, then **Audit log** | "Every scoring run and decision is logged, and blind jobs never store names." |
| 10 | **How it works** page | "This is where the AI is: SBERT compares meaning, blended with keywords." |

Practise it once tonight, with a timer. If you run short, drop steps 8 and 9.

## 3. Numbers to know

| What | Number | Source |
|---|---|---|
| Automated tests | 168 passing (72 + 63 + 33) | `npm run test:all` |
| Time per résumé, upload to scored | 0.24 s mean, 0.42 s at the 95th percentile (target under 5 s) | `tests/performance/RESULTS.md` |
| Batch of 100 résumés | 18 s, none failed (target under 3 min) | same |
| Parsing accuracy | 98.5% of 200 fields on the first run (target 90%) | `tests/evaluation/PARSING_RESULTS.md` |
| Precision@10 | 60% with "maybe" as half (30% strict, 90% lenient); target 75%; one reviewer | the test report, section 6.2 |
| Usability | 4.0 out of 5 average, one tester; "works without instructions" scored 2 | the test report, section 7 |
| Issues found and fixed | 13 | the test report, section 8 |
| Score | skills 40%, experience 25%, education 15%, text 20% (keywords 40%, meaning 60%) | `PROGRESS.md` |

## 4. Likely questions, and honest answers

**What is the AI in this project?**
A pre-trained sentence-embedding model (SBERT, all-MiniLM-L6-v2) that compares the meaning of a résumé and the job description, and neural OCR for scanned PDFs. The rest is classical NLP (TF-IDF) and rules. There is no generative model yet; an AI explanation is planned.

**Did you train a model?**
No. We use pre-trained models. The thresholds that tune them, such as the SBERT score band, were chosen by hand from measurements on sample résumés.

**Why SBERT, not just keywords?**
Keywords miss synonyms: "built dashboards" and "data visualization" mean the same thing. SBERT compares meaning. We blend the two, 40% keywords and 60% meaning, and show both figures so the recruiter can see when they disagree.

**How is the score calculated?**
Four parts, each 0 to 100, with adjustable weights that default to 40 / 25 / 15 / 20. If a job sets no minimum for experience or education, that part is left out and its weight is shared among the others.

**How do you handle bias?**
Blind screening removes names, emails, phones, gender terms, age indicators and school names before scoring, and hides them in the interface until a candidate is shortlisted. We tested it with a name-swap check: the same résumé under a different name, gender and school scores identically. It does not hide employers or graduation years, and the "fairness" figure is a process indicator, not a bias audit.

**How accurate is it?**
Parsing: 98.5% of fields on 25 clean synthetic résumés, which is an upper bound for real ones. Ranking agreement with a person: 60% on one reviewer, below the 75% target. We are collecting a second reviewer. The honest summary is: fast and well tested, with accuracy against people still to be proven on more data.

**Why is Precision@10 below the target?**
Two real causes: experience counts total years, not relevant years (a QA engineer with 5 years gets full experience marks for a data analyst job), and a résumé copied from the job description can rank high. Both are known and listed as next steps.

**What about résumés written to match the job description?**
The keyword overlap goes to 100 for word-for-word copies, against at most 58 for genuine résumés, and their experience score is low. The app shows both numbers. It does not flag them automatically; that is a next step.

**Scanned résumés?**
They are read with OCR, labelled "Scanned", with a warning when confidence is low. Only the first 6 pages are read. We have not benchmarked scans.

**How did you test it?**
168 automated tests: unit tests for parsing and the score formula, 44 integration tests that start the real API, database and scoring service, and website tests. A benchmark for speed, a parsing-accuracy check, and a usability session. The tests found 13 issues, all fixed.

**Is it secure?**
Passwords are hashed, logins use signed tokens, roles are enforced on the server, a recruiter can only see their own jobs, deactivating an account ends its session at once, and the audit log cannot be edited. We have not done a security audit, there is no token refresh (a login lasts 7 days), and there is no rate limiting.

**Can it scale / is it deployed?**
Not deployed yet. It scores 100 résumés in 18 s on a laptop, scoring two at a time. Résumé files are on local disk, so next steps are Docker and file storage in the cloud.

**What is not built?**
The AI explanation, and the PRD's future-work items (Resume Doctor, interview-question generator, talent re-discovery, learning from recruiter feedback).

**Where does résumé data go?**
It stays on your own server and database. The scoring service runs locally and nothing is sent to an outside AI service.

## 5. Do not say

- "100% accurate", or any accuracy not in the table above.
- "Tested with several users" (it was one tester and one reviewer).
- "Trained" or "fine-tuned" (nothing was).
- "Deployed" or "production-ready".
- "The AI decides" (the app ranks and explains; a recruiter decides).
- Anything about the AI explanation as if it exists.

## 6. If something breaks during the demo

| Problem | Do this |
|---|---|
| The page won't load or the API errors | Check the three terminals are running; restart the API |
| Atlas will not connect | Use the in-memory fallback (section 1), skip the admin step |
| Uploads sit on "processing" | The scoring service is still loading; wait 10 seconds or restart it with the offline flag |
| Anything fails mid-demo | Say what it is, open the test report or the benchmark results, and continue; evaluators care more about honesty than a flawless run |
