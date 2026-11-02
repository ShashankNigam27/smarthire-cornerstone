# Job4: Data Analyst (25 résumés), answer key

Expected result when the batch is uploaded to a job made from `Job4_Data_Analyst_JD.txt` with the default settings (weights 40 / 25 / 15 / 20, blind screening off, requirements filled in with **Extract requirements from description**). Totals should match to within 1 point. Checked through the real upload pipeline.

Extraction should find **11 skills** (SQL, Python, Pandas, Data Visualization, Power BI, Tableau, Excel, A/B Testing, Statistics, ETL, Agile), **2+ years** and a **bachelor's** minimum.

Every candidate holds a B.Tech. All are single-column documents with standard headings (Professional Summary, Core Skills, Professional Experience, Projects, Education, Certifications) and selectable text. 21 are PDFs and 4 are Word files. All names, employers, figures and phone numbers are invented; the phone numbers are random and may coincide with real ones, so do not call them.

| # | Candidate | What it is | Skills | Years | Keywords | Meaning | Total | Notes |
|---|---|---|---|---|---|---|---|---|
| 1 | **Ananya Deshmukh** | best fit | 11/11 | 6.4 | 54 | 100 | **96** | Every skill, six years, IIT |
| 2 | **Arpit Dubey** | TAILORED: copies the job description | 11/11 | 1.4 | 100 | 98 | **92** | Copies the job description's requirements and duties; about a year of experience |
| 3 | Harsh Vardhan Tiwari | strong fit | 10/11 | 5.3 | 58 | 91 | **92** | Five years over two employers; no ETL |
| 4 | Jyoti Parmar | strong fit (overqualified manager) | 10/11 | 9.4 | 56 | 91 | **92** | Nine years and a manager: more senior than the job asks |
| 5 | Rohan Kulkarni | strong fit | 10/11 | 4.4 | 48 | 93 | **91** | No Tableau |
| 6 | Meghna Rao | strong fit (Word, other date style) | 9/11 | 3.3 | 43 | 90 | **87** | Dates written 08/2023 and "till date" |
| 7 | **Tanvi Saxena** | TAILORED: copies the job description | 11/11 | 0.9 | 100 | 99 | **86** | Copies the job description's sentences; under a year of experience |
| 8 | Sneha Kapoor | strong fit | 9/11 | 4.2 | 41 | 85 | **86** | Four years; no ETL or Agile |
| 9 | Rahul Mehra | strong fit (Word) | 8/11 | 3.8 | 41 | 76 | **82** | Tableau-first; no ETL, Power BI or Agile |
| 10 | Farhan Ali | good fit (career gap) | 7/11 | 4.7 | 46 | 92 | **80** | Ten-month gap between two jobs; both counted |
| 11 | Divya Iyer | good fit | 7/11 | 3.3 | 51 | 79 | **79** | Power BI-centred; no Tableau, Statistics, A/B Testing or ETL |
| 12 | **Aditya Pillai** | TAILORED: keyword-stuffed | 11/11 | 0.5 | 43 | 92 | **76** | A long list of tools; six-month internship |
| 13 | Karan Bhatia | good fit (overlapping jobs) | 7/11 | 4.4 | 41 | 63 | **76** | Freelance work overlaps his job (counted once); his earlier role was not analytics |
| 14 | **Simran Kaur** | TAILORED: keyword-stuffed | 11/11 | 0.3 | 54 | 93 | **74** | A wall of tools and buzzwords; four-month internship |
| 15 | Ishita Menon | fresher (internships and projects) | 8/11 | 1.3 | 40 | 83 | **74** | Two internships and a new job; strong projects |
| 16 | Nikhil Sharma | good fit | 6/11 | 2.9 | 44 | 71 | **74** | Tableau-centred, shorter experience |
| 17 | Lakshmi Narayanan | partial fit (BI developer, Word) | 6/11 | 3.4 | 38 | 70 | **73** | Strong on SQL, ETL and Power BI; no Python or Statistics |
| 18 | Shruti Bansal | partial fit (no SQL) | 6/11 | 2.8 | 32 | 57 | **71** | No SQL, a core requirement |
| 19 | Gaurav Pandey | partial fit | 5/11 | 2.4 | 34 | 61 | **68** | Operations reporting, light on analysis |
| 20 | Pooja Nair | no dates (years only stated) | 5/11 | 3.0 (stated) | 29 | 42 | **65** | No dated roles: years come from the summary, and a warning appears |
| 21 | Siddharth Joshi | career changer (five years in QA) | 4/11 | 5.5 | 26 | 56 | **63** | Five years in software testing, not analytics |
| 22 | Vikrant Chauhan | weak fit (backend developer) | 3/11 | 3.3 | 17 | 42 | **57** | A Java developer |
| 23 | Varun Reddy | weak fit (web developer) | 2/11 | 2.4 | 15 | 53 | **55** | A front-end developer |
| 24 | Mohit Rawat | fresher (no experience) | 7/11 | none | 36 | 72 | **52** | No work experience: projects and certificates only, a warning appears |
| 25 | Neha Kulshreshtha | weak fit (embedded engineer) | 2/11 | 4.4 | 14 | 13 | **50** | An embedded engineer |

## What to look for

- **The best fit** (Ananya Deshmukh) ranks first with a clear gap. Strong fits follow in the order of skills covered; the manager with nine years (Jyoti Parmar) is a strong fit who is more senior than the job needs.
- **Tailored résumés** (Arpit Dubey, rank 2, Tanvi Saxena, rank 7, Aditya Pillai, rank 12, Simran Kaur, rank 14): the word-for-word ones have a keyword overlap near 100 and every skill, but under 1.5 years of experience. The keyword-stuffed ones list nearly every tool but have only an internship. A recruiter should treat these as flags, not strengths. Note that a word-for-word résumé can outrank genuine strong fits (Arpit Dubey is above Rohan Kulkarni and Meghna Rao): the keyword and meaning figures and the low experience score are what give it away.
- **Edge cases:** no dated roles (Pooja Nair: years stated in the summary, one warning), no experience at all (Mohit Rawat: projects only, one warning), overlapping jobs (Karan Bhatia), a career gap (Farhan Ali), a fresher with internships (Ishita Menon), a career changer (Siddharth Joshi), Word files, and other date styles.
- **Known limit:** experience counts total years, not relevant years, so unrelated-field candidates with several years (the testing, Java and embedded profiles) still earn full experience marks. They rank near the bottom because their skills and wording do not match.

Regenerate this batch with `tests/data/make_job4.py` and this key with `tests/data/write_job4_key.py`.
