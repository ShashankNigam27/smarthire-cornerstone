# Answer key for the three test batches

Expected results when each batch is uploaded to its own job in SmartHire with the **default settings**: weights 40 / 25 / 15 / 20 (skills / experience / education / text), blind screening off, requirements filled in with **Extract requirements from description**. Totals should match to within 1 point. Everything in this folder is synthetic test data (see README.md).

## Job1: Backend Engineer (20 résumés)

Extraction should find **12 skills**: REST APIs, Java, Spring Boot, PostgreSQL, Redis, Kafka, Docker, AWS, CI/CD, Testing, Linux, Git; **2+ years**; **bachelor** minimum.

| # | Candidate | What it is | Skills | Years | Exp | Edu | Keywords | Meaning | Total | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **Sawan Baretha** | Best fit | 12/12 | 5.8 | 100 | 100 | 49 | 100 | **96** | Named test candidate, built to be the best fit |
| 2 | Rohan Jatav | Strong fit | 11/12 | 3.4 | 100 | 100 | 53 | 100 | **93** |  |
| 3 | Pushpendra Kori | Strong fit | 11/12 | 3.3 | 100 | 100 | 43 | 94 | **92** |  |
| 4 | Neha Sharma | Strong fit | 11/12 | 3.8 | 100 | 100 | 46 | 100 | **92** |  |
| 5 | Shivam Rajoriya | Strong fit | 10/12 | 3.0 | 100 | 100 | 47 | 100 | **89** |  |
| 6 | **Manoj Lodhi** | TAILORED: copies the JD | 12/12 | 1.1 | 55 | 100 | 100 | 91 | **88** | TAILORED: summary, skills and bullets repeat the job description (first four duties word for word) |
| 7 | Prashant | Good fit | 9/12 | 2.5 | 100 | 100 | 41 | 100 | **85** |  |
| 8 | Uttam Chaturvedi | Good fit | 9/12 | 2.7 | 100 | 100 | 34 | 97 | **84** |  |
| 9 | Sameer Kummariya | Good fit | 8/12 | 2.3 | 100 | 100 | 38 | 93 | **81** |  |
| 10 | Vinit Patidar | Good fit | 8/12 | 2.6 | 100 | 100 | 45 | 86 | **81** |  |
| 11 | Shashank Bhadoriya | Good fit | 7/12 | 2.8 | 100 | 100 | 41 | 87 | **77** |  |
| 12 | Shivansh Gupta | Partial fit | 7/12 | 2.0 | 100 | 100 | 40 | 89 | **77** |  |
| 13 | **Shatakshi Sharma** | TAILORED: keyword-stuffed | 12/12 | 0.4 | 20 | 100 | 52 | 94 | **75** | TAILORED: keyword-stuffed (every required skill listed, almost no experience) |
| 14 | Pragya Madame | Partial fit | 6/12 | 2.0 | 100 | 100 | 36 | 66 | **71** |  |
| 15 | Neeraj Chhalotra | Partial fit | 5/12 | 1.9 | 95 | 100 | 24 | 76 | **67** |  |
| 16 | Tanishq Tirpude | Partial fit | 5/12 | 1.9 | 95 | 100 | 28 | 70 | **66** |  |
| 17 | Shivam Sanodiya | Weak (adjacent field) | 3/12 | 1.0 | 50 | 100 | 18 | 62 | **46** | adjacent field: QA automation engineer |
| 18 | Mansi | Unrelated field | 0/12 | 2.2 | 100 | 100 | 9 | 23 | **43** | unrelated field: Civil engineer |
| 19 | Pankaj Sahu | Unrelated field | 0/12 | 2.9 | 100 | 100 | 5 | 1 | **41** | unrelated field: Graphic designer |
| 20 | Mayank Nagar | Weak (adjacent field) | 2/12 | 0.8 | 40 | 50 | 11 | 49 | **31** | adjacent field: QA automation engineer |

**Tailored résumés to flag in this batch** (keyword overlap with the job description is unusually high while experience is low):

- **Manoj Lodhi** (rank 6, overlap 100, experience 55/100): summary, skills and bullets repeat the job description (first four duties word for word).
- **Shatakshi Sharma** (rank 13, overlap 52, experience 20/100): keyword-stuffed (every required skill listed, almost no experience).

## Job2: SDE-2 (Software Development Engineer II) (30 résumés)

Extraction should find **16 skills**: Java, Golang, REST APIs, Testing, PostgreSQL, MongoDB, Redis, Kafka, Docker, Kubernetes, AWS, CI/CD, Agile, Python, Problem Solving, Mentoring; **4+ years**; **bachelor** minimum.

| # | Candidate | What it is | Skills | Years | Exp | Edu | Keywords | Meaning | Total | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **Yashraj Naapara** | Best fit | 16/16 | 7.8 | 100 | 100 | 47 | 85 | **94** | Named test candidate, built to be the best fit |
| 2 | **Piyush Mandloi** | TAILORED: copies the JD | 16/16 | 2.6 | 65 | 100 | 100 | 100 | **91** | TAILORED: summary, skills and bullets repeat the job description word for word |
| 3 | Rishabh Sahu | Strong fit | 15/16 | 5.1 | 100 | 100 | 47 | 77 | **91** |  |
| 4 | Nilesh Parmar | Strong fit | 15/16 | 6.0 | 100 | 100 | 46 | 74 | **90** |  |
| 5 | Pushpendra Pratap | Strong fit | 14/16 | 5.8 | 100 | 100 | 51 | 78 | **89** |  |
| 6 | Yuvraj Prajapati | Strong fit | 14/16 | 5.6 | 100 | 100 | 53 | 75 | **88** |  |
| 7 | Somya Jadon | Strong fit | 14/16 | 5.8 | 100 | 100 | 46 | 74 | **88** |  |
| 8 | Rajjan Shukla | Strong fit | 14/16 | 5.8 | 100 | 100 | 47 | 75 | **88** |  |
| 9 | **Shourya Agarwal** | TAILORED: copies the JD | 16/16 | 1.9 | 48 | 100 | 100 | 85 | **85** | TAILORED: summary, skills and bullets repeat the job description (first four duties word for word) |
| 10 | Shrey Sahare | Good fit | 12/16 | 4.9 | 100 | 100 | 37 | 100 | **85** |  |
| 11 | Raj Soni | Good fit | 12/16 | 4.2 | 100 | 100 | 41 | 86 | **84** |  |
| 12 | Uday Thakur | Good fit | 12/16 | 5.2 | 100 | 100 | 41 | 86 | **84** |  |
| 13 | Siddharth Sonekar | Good fit | 12/16 | 4.4 | 100 | 100 | 44 | 76 | **83** |  |
| 14 | Rishit Mehra | Good fit | 12/16 | 4.8 | 100 | 100 | 41 | 72 | **82** |  |
| 15 | Rishabh Singh | Good fit | 11/16 | 5.2 | 100 | 100 | 35 | 81 | **80** |  |
| 16 | Neha Parmar | Good fit | 11/16 | 5.8 | 100 | 100 | 39 | 72 | **79** |  |
| 17 | **Preet Pawar** | TAILORED: keyword-stuffed | 16/16 | 1.1 | 28 | 100 | 57 | 89 | **77** | TAILORED: keyword-stuffed (every required skill listed, almost no experience) |
| 18 | Tanishka Lovevanshi | Good fit | 10/16 | 4.3 | 100 | 100 | 36 | 67 | **76** |  |
| 19 | Pratham Soni | Partial fit | 7/16 | 3.8 | 95 | 100 | 29 | 73 | **67** |  |
| 20 | Ravindra Mehra | Partial fit | 7/16 | 3.5 | 88 | 100 | 40 | 78 | **67** |  |
| 21 | Kunal Sharma | Partial fit | 9/16 | 2.5 | 62 | 100 | 37 | 71 | **64** |  |
| 22 | Mayank Shrivastava | Partial fit | 9/16 | 3.1 | 78 | 50 | 40 | 76 | **62** |  |
| 23 | Rishika Dashore | Partial fit | 7/16 | 2.8 | 70 | 100 | 35 | 75 | **62** |  |
| 24 | Vaibhav Upadhyay | Partial fit | 7/16 | 3.0 | 75 | 100 | 37 | 65 | **62** |  |
| 25 | Pratik Soni | Weak (adjacent field) | 3/16 | 2.2 | 55 | 100 | 12 | 56 | **44** | adjacent field: Android developer |
| 26 | Priyanshu Soundarkar | Unrelated field | 0/16 | 4.2 | 100 | 100 | 7 | 6 | **41** | unrelated field: Graphic designer |
| 27 | Prince Gautam | Weak (adjacent field) | 3/16 | 1.6 | 40 | 100 | 12 | 46 | **39** | adjacent field: Frontend developer |
| 28 | Prachi Rajput | Weak (adjacent field) | 4/16 | 0.9 | 22 | 100 | 9 | 37 | **36** | adjacent field: Android developer |
| 29 | Yogita Parmar | Unrelated field | 0/16 | 2.8 | 70 | 100 | 5 | 0 | **33** | unrelated field: Accounts executive |
| 30 | Shivam Kumar | Weak (adjacent field) | 4/16 | 0.8 | 20 | 100 | 10 | 11 | **32** | adjacent field: Frontend developer |

**Tailored résumés to flag in this batch** (keyword overlap with the job description is unusually high while experience is low):

- **Piyush Mandloi** (rank 2, overlap 100, experience 65/100): summary, skills and bullets repeat the job description word for word.
- **Shourya Agarwal** (rank 9, overlap 100, experience 48/100): summary, skills and bullets repeat the job description (first four duties word for word).
- **Preet Pawar** (rank 17, overlap 57, experience 28/100): keyword-stuffed (every required skill listed, almost no experience).

## Job3: Senior AI Engineer (25 résumés)

Extraction should find **15 skills**: Machine Learning, Deep Learning, NLP, Python, PyTorch, TensorFlow, LLMs, scikit-learn, FastAPI, Docker, Kubernetes, AWS, Spark, Mentoring, Git; **5+ years**; **bachelor** minimum.

| # | Candidate | What it is | Skills | Years | Exp | Edu | Keywords | Meaning | Total | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **Shashank Nigam** | Best fit | 15/15 | 8.3 | 100 | 100 | 56 | 84 | **95** | Named test candidate, built to be the best fit |
| 2 | Rashi Jain | Strong fit | 14/15 | 8.6 | 100 | 100 | 58 | 93 | **93** |  |
| 3 | Yatish Kag | Strong fit | 14/15 | 7.1 | 100 | 100 | 53 | 86 | **92** |  |
| 4 | Shaurya Shukla | Strong fit | 13/15 | 7.9 | 100 | 100 | 52 | 80 | **89** |  |
| 5 | Vivek Singh Sisodiya | Strong fit | 13/15 | 7.3 | 100 | 100 | 54 | 86 | **89** |  |
| 6 | **Pratham Sohani** | TAILORED: copies the JD | 15/15 | 2.9 | 58 | 100 | 100 | 88 | **88** | TAILORED: summary, skills and bullets repeat the job description (first four duties word for word) |
| 7 | Vivek Dangi | Strong fit | 13/15 | 7.4 | 100 | 100 | 52 | 78 | **88** |  |
| 8 | Naman Pakshwar | Good fit | 11/15 | 6.3 | 100 | 100 | 52 | 79 | **83** |  |
| 9 | Sumit Rawat | Good fit | 11/15 | 7.2 | 100 | 100 | 47 | 86 | **83** |  |
| 10 | Monil Patidar | Good fit | 11/15 | 6.9 | 100 | 100 | 48 | 85 | **83** |  |
| 11 | Shagun Shrivastava | Good fit | 11/15 | 6.8 | 100 | 100 | 42 | 87 | **83** |  |
| 12 | Nayan Jain | Good fit | 10/15 | 6.5 | 100 | 100 | 52 | 82 | **81** |  |
| 13 | Pranjal Namdev | Good fit | 10/15 | 5.9 | 100 | 100 | 43 | 81 | **80** |  |
| 14 | **Sourabh Singh Tomar** | TAILORED: keyword-stuffed | 15/15 | 1.1 | 22 | 100 | 60 | 100 | **77** | TAILORED: keyword-stuffed (every required skill listed, almost no experience) |
| 15 | Lakshya Patole | Partial fit | 8/15 | 4.8 | 96 | 100 | 43 | 79 | **73** |  |
| 16 | Suryansh Singh | Partial fit | 8/15 | 4.5 | 90 | 100 | 33 | 82 | **71** |  |
| 17 | Vivek Kumar | Partial fit | 9/15 | 3.9 | 78 | 100 | 39 | 60 | **69** |  |
| 18 | Tarun Kotiya | Partial fit | 8/15 | 4.5 | 90 | 50 | 42 | 84 | **65** |  |
| 19 | Kushagra Sahu | Partial fit | 8/15 | 4.3 | 86 | 50 | 43 | 81 | **63** |  |
| 20 | Radhika Nayak | Weak (adjacent field) | 5/15 | 2.2 | 44 | 100 | 14 | 55 | **47** | adjacent field: Data analyst |
| 21 | Prabhanshu Katra | Unrelated field | 0/15 | 4.9 | 98 | 100 | 4 | 37 | **44** | unrelated field: HR executive |
| 22 | Vyom Dinkar | Weak (adjacent field) | 4/15 | 1.2 | 24 | 100 | 20 | 50 | **39** | adjacent field: QA automation engineer |
| 23 | Yash Phulre | Weak (adjacent field) | 4/15 | 1.3 | 26 | 100 | 16 | 26 | **37** | adjacent field: Android developer |
| 24 | Piyush Lilhare | Weak (adjacent field) | 3/15 | 1.0 | 20 | 100 | 11 | 29 | **32** | adjacent field: Data analyst |
| 25 | Shahid Khan | Unrelated field | 0/15 | 1.6 | 32 | 100 | 10 | 3 | **24** | unrelated field: Mechanical design engineer |

**Tailored résumés to flag in this batch** (keyword overlap with the job description is unusually high while experience is low):

- **Pratham Sohani** (rank 6, overlap 100, experience 58/100): summary, skills and bullets repeat the job description (first four duties word for word).
- **Sourabh Singh Tomar** (rank 14, overlap 60, experience 22/100): keyword-stuffed (every required skill listed, almost no experience).

## What to look for

- **The named candidates** (Sawan Baretha in Job1, Yashraj Naapara in Job2, Shashank Nigam in Job3) are each built to be the clear best fit of their batch: every required skill, experience well above the minimum, and a degree that meets it. Each ranks first.
- **Tailored résumés** repeat the job description. The word-for-word ones copy its summary, its requirements line and its duties, so their **keyword overlap is 95 to 100**, far above the 25 to 58 of genuine résumés, yet their experience is below the minimum, so they land in the middle of the ranking (85 to 91) rather than at the top. The keyword-stuffed ones list every required skill with almost no experience (keyword overlap 52 to 60, experience 20 to 28). In the app, compare the keyword and meaning numbers in the "Why" tooltip.
- **Range:** each batch runs from a near-perfect fit down through strong, good and partial fits to adjacent-field and unrelated résumés (scores from the mid 20s to the mid 90s).
- **File types:** about one résumé in five is a Word (.docx) file; the rest are PDFs.

## Things this data exposed in SmartHire

Two earlier findings are fixed: single-word names (Mansi, Prashant) are now read, and B.Des degrees (Pankaj Sahu, Priyanshu Soundarkar) count as a bachelor's. Still open:

1. **Experience counts total years, not relevant years.** The unrelated-field résumés with long careers (for example Mansi, 2.0 years) earn full experience points, so a few rank above weak adjacent-field résumés. That follows the PRD formula, but it is worth knowing.
2. **A tailored résumé can outrank genuine good-fit résumés** (for example Manoj Lodhi at 88 beats several good fits in Job1), so keyword overlap should be read together with experience, which is why the app shows the keyword and meaning scores separately.

