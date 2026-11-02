# Language model check: qwen2.5:3b on the 25 Job4 candidates

Measured 2026-11-02 by `tests/evaluation/llm_check.mjs`, through the real API, with the real scoring service and Ollama on this computer.

| Measurement | Explanation | Interview questions |
|---|---|---|
| Time per answer, mean (n = 25) | 2.2 s | 7.1 s |
| Median | 1.8 s | 7.1 s |
| 95th percentile | 3.2 s | 8.6 s |
| Slowest (the first call includes loading the model) | 4.7 s | 8.7 s |
| Answers that passed the fact check (used as written) | 25 of 25 (100%) | 25 of 25 (100%) |
| ...of which on the first try | 18 of 25 | 25 of 25 |
| Fell back to the standard text | 0 | 0 |

No answer fell back to the standard text.

**Where the model ran** (`ollama ps` right after the run):

```
NAME          ID              SIZE      PROCESSOR    CONTEXT    RUNNER      UNTIL               
qwen2.5:3b    357c53fb659c    2.1 GB    100% GPU     2048       llamacpp    29 minutes from now
```

Machine: Intel(R) Core(TM) i5-10500H CPU @ 2.50GHz, 16 GB RAM, NVIDIA GTX 1650 Max-Q (4 GB). The model answers with the temperature at 0.2 and a fixed seed, so the wording is steady between runs.

## What it wrote

### Best fit (rank 1, score 96)

**Explanation** (model, 3.0 s): **Strong fit.** Covers 11 of 11 required skills, has 6.4 years of experience, enough for the 2+ asked for, meets the education requirement, and its wording matches the job description closely.

- + Covers 11 of 11 required skills (SQL, Python, Pandas and Data Visualization and others).
- + Experience meets the requirement: 6.4 years against the 2+ the job asks for.
- + Education meets the requirement.


**Questions** (model, 4.7 s):

1. *Go deeper:* Can you walk me through a complex SQL query you've written and how you ensured its accuracy and efficiency?
2. *Go deeper:* Could you share an example of Python automation you developed and how you validated its effectiveness?
3. *Go deeper:* What project are you most proud of, and what changes would you suggest for future projects?
4. *Looking ahead:* What key achievements do you envision accomplishing within the first three months?

### Copies the job description (rank 2, score 92)

**Explanation** (model, 3.1 s): **Possible fit.** Covers 11 of 11 required skills and meets the education requirement, but is 0.6 years short of the 2+ years of experience asked for, and its wording is almost identical to the job description, so it may be copied.

- + Covers 11 of 11 required skills (SQL, Python, Pandas and Data Visualization and others).
- + Education meets the requirement.
- + The résumé wording matches the job description closely (text match 99 out of 100).
- − Experience falls short: 1.4 years, 0.6 short of the 2+ the job asks for.
- − The résumé wording is almost identical to the job description (keyword match 100 out of 100) while experience is below what the job asks, so it may be copied rather than based on real work.

**Questions** (model, 5.9 s):

1. *Check the claims:* Can you share a project where you used SQL to solve a complex problem and explain the result?
2. *Experience:* Which project demonstrates your ability to handle the 2+ years of experience required?
3. *Go deeper:* Could you walk me through a challenging SQL query you wrote and how you ensured its accuracy?
4. *Go deeper:* Can you describe a Python script you developed for analysis or automation and how you tested it?
5. *Looking ahead:* What are your goals for the first three months in this role?

### Weak fit (rank 25, score 50)

**Explanation** (model, 1.3 s): **Weak fit.** Has 4.4 years of experience, enough for the 2+ asked for, but is missing 9 required skills.

- + Experience meets the requirement: 4.4 years against the 2+ the job asks for.
- + Education meets the requirement.
- − Missing 9 required skills: SQL, Pandas, Data Visualization and Power BI and others.

**Questions** (model, 7.9 s):

1. *Close a gap:* The job requires SQL skills. Can you share any experience or similar tools you've used?
2. *Close a gap:* The job requires Pandas skills. Can you share any experience or similar tools you've used?
3. *Close a gap:* The job requires Data Visualization skills. Can you share any experience or similar tools you've used?
4. *Go deeper:* Can you describe a Python project you worked on, including the problem it solved and how you tested it?
5. *Go deeper:* Can you describe a complex Excel project you've worked on and how you ensured its accuracy?
6. *Looking ahead:* What are your goals for the first three months in this role?

### Every explanation summary

| Rank | Score | Fit | Written by | Summary |
|---|---|---|---|---|
| 1 | 96 | Strong fit | model | Covers 11 of 11 required skills, has 6.4 years of experience, enough for the 2+ asked for, meets the education requirement, and its wording matches the job description closely. |
| 2 | 92 | Possible fit | model | Covers 11 of 11 required skills and meets the education requirement, but is 0.6 years short of the 2+ years of experience asked for, and its wording is almost identical to the job description, so it may be copied. |
| 3 | 92 | Strong fit | model | Covers 10 of 11 required skills, has 5.3 years of experience, meets the education requirement, and its wording matches the job description closely, but is missing 1 required skill. |
| 4 | 92 | Strong fit | model | Covers 10 of 11 required skills, has 9.4 years of experience, meets the education requirement, and its wording matches the job description closely, but is missing 1 required skill. |
| 5 | 91 | Strong fit | model | Covers 10 of 11 required skills, has 4.4 years of experience, meets the education requirement, and its wording matches the job description closely, but is missing 1 required skill. |
| 6 | 87 | Strong fit | model | Covers 9 of 11 required skills, has 3.3 years of experience, meets the education requirement, and its wording matches the job description closely, but is missing 2 required skills. |
| 7 | 86 | Possible fit | model | Covers 11 of 11 required skills and meets the education requirement, but is 1.1 years short of the 2+ years of experience asked for and its wording is almost identical to the job description, so it may be copied. |
| 8 | 86 | Strong fit | model | Covers 9 of 11 required skills, has 4.2 years of experience, enough for the 2+ asked for, but is missing 2 required skills. |
| 9 | 82 | Strong fit | model | Covers 8 of 11 required skills, has 3.8 years of experience, which is enough for the 2+ asked for, but is missing 3 required skills. |
| 10 | 80 | Strong fit | model | Has 4.7 years of experience, enough for the 2+ asked for, meets the education requirement, but is missing 4 required skills. |
| 11 | 79 | Possible fit | model | Has 3.3 years of experience, enough for the 2+ asked for, but is missing 4 required skills and meets the education requirement. |
| 12 | 76 | Possible fit | model | Meets all required skills and education criteria, but is 1.5 years short of the 2+ years of experience asked for. |
| 13 | 76 | Possible fit | model | Has 4.4 years of experience, enough for the 2+ asked for, but is missing 4 required skills. |
| 14 | 74 | Possible fit | model | Meets all required skills and education criteria, but is 1.7 years short of the 2+ years of experience asked for. |
| 15 | 74 | Possible fit | model | Covers 8 of 11 required skills and meets the education requirement, but is missing 3 required skills and is 0.7 years short of the 2+ years of experience asked for. |
| 16 | 74 | Possible fit | model | Has 2.9 years of experience, enough for the 2+ asked for, but is missing 5 required skills. |
| 17 | 73 | Possible fit | model | Has 3.4 years of experience, enough for the 2+ asked for, but is missing 5 required skills. |
| 18 | 71 | Possible fit | model | Has 2.8 years of experience, enough for the 2+ asked for, but is missing 5 required skills. |
| 19 | 68 | Possible fit | model | Has 2.4 years of experience, enough for the 2+ asked for, but is missing 6 required skills. |
| 20 | 65 | Possible fit | model | Has 3 years of experience, enough for the 2+ asked for, but is missing 6 required skills. |
| 21 | 63 | Weak fit | model | Has 5.5 years of experience, enough for the 2+ asked for, but is missing 7 required skills. |
| 22 | 57 | Weak fit | model | Has 3.3 years of experience, which is enough for the 2+ years asked for, but is missing 8 required skills. |
| 23 | 55 | Weak fit | model | Has 2.4 years of experience, enough for the 2+ years asked for, but is missing 9 required skills. |
| 24 | 52 | Weak fit | model | Meets the education requirement, but is missing 4 required skills and has no work experience on the résumé. |
| 25 | 50 | Weak fit | model | Has 4.4 years of experience, enough for the 2+ asked for, but is missing 9 required skills. |

## How to read this

- Time is measured at the API, from the click to the answer, so it includes the fact check and the database write.
- "Passed the fact check" means the answer mentioned no number or skill outside the candidate's facts, no personal attribute, and the fit label the rules chose. It does not mean the wording is good: read the samples above.
- Only 25 synthetic candidates from one job were measured, on one laptop. The figures describe this setup, not every machine.
