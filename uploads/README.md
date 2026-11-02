# Test data for SmartHire

Four job descriptions and 100 résumés for testing the ranking.

| Folder | Role | Résumés | Best fit (built to rank first) |
|---|---|---|---|
| `Job1/` | Backend Engineer | 20 | Sawan Baretha |
| `Job2/` | SDE-2 | 30 | Yashraj Naapara |
| `Job3/` | Senior AI Engineer | 25 | Shashank Nigam |
| `Job4/` | Data Analyst (every candidate a B.Tech) | 25 | Ananya Deshmukh |

Each folder has one job description (`*_JD.txt`) and its résumés (`*_Resume.pdf` / `*_Resume.docx`). `ANSWER_KEY.md` (and `.csv`) lists the
expected rank and score of every résumé in Job1 to Job3 and which ones are tailored to the job description. Job4 has its own key in
`Job4/ANSWER_KEY.md`; it uses invented names and is the batch intended for the usability session and the "pick your own top 10" comparison (it covers a best fit,
strong fits, freshers, a career changer, a career gap, résumés with no dates or no experience, weak fits, and four tailored résumés).

The expected scores depend on today's date for anyone whose last job says "Present", so they drift by about a point a month; the keys were refreshed on 2026-11-02.

## How to use

1. Create a job: paste the text of the folder's `*_JD.txt` as the description and click **Extract requirements from description**.
2. Upload every résumé in that folder to the job (select them all, up to 200 at a time).
3. Compare the ranking with `ANSWER_KEY.md`.

## What is in each batch

Each batch mixes best-fit, strong, good, partial and weak candidates, résumés from unrelated fields, and a few résumés **tailored to the job
description** (two copy it word for word, one is stuffed with keywords) so you can practise flagging them. All résumés are single-column, use
standard headings (Summary, Skills, Experience, Projects, Education, Certifications) and have selectable text.

## Important: this is synthetic data

- The 75 names come from the class list you supplied. Everything else is invented: employers, job titles, dates, skills, projects, degrees, institutes
  and numbers. Nothing here describes the real people whose names are used.
- Phone numbers (`+91 ...`) are randomly generated and may coincide with real numbers, so do not call them. Emails use `example.com`, a domain reserved for examples.
- Names excluded as requested: Sachin Meena, Vinay Sen, Rishabh Dev Rai, Naman Shilpkar, Puneet Rai. The range BTIT24O1079 to BTIT24O1156 had only 73 usable names,
  so Kunal Sharma and Kushagra Sahu (enrollments 1077 and 1078, just below the range) were added to make 75.
- Do not put these files in `server/uploads/`, which is where the app stores its own uploaded files.
