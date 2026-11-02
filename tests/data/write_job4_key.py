"""Scores every uploads/Job4 resume with the project's own ML code and the four-part formula (40 / 25 / 15 / 20),
then writes uploads/Job4/ANSWER_KEY.md and ANSWER_KEY.csv.

Run from the project root with the ml-service virtual environment (the semantic model must be installed):
    ml-service\\.venv\\Scripts\\python tests\\data\\write_job4_key.py
"""

import csv
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "ml-service"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import semantic  # noqa: E402
from analyzer import analyze  # noqa: E402
from jd_parser import parse_job_description  # noqa: E402
from make_job4 import RESUMES  # noqa: E402

UP = ROOT / "uploads" / "Job4"
RANK = {"none": 0, "diploma": 1, "bachelor": 2, "master": 3, "phd": 4}
NOTES = {
    "Ananya_Deshmukh_Resume.pdf": "Every skill, six years, IIT",
    "Rohan_Kulkarni_Resume.pdf": "No Tableau",
    "Meghna_Rao_Resume.docx": "Dates written 08/2023 and \"till date\"",
    "Karan_Bhatia_Resume.pdf": "Freelance work overlaps his job (counted once); his earlier role was not analytics",
    "Ishita_Menon_Resume.docx": "Two internships and a new job; strong projects",
    "Siddharth_Joshi_Resume.pdf": "Five years in software testing, not analytics",
    "Pooja_Nair_Resume.pdf": "No dated roles: years come from the summary, and a warning appears",
    "Vikrant_Chauhan_Resume.pdf": "A Java developer",
    "Tanvi_Saxena_Resume.pdf": "Copies the job description's sentences; under a year of experience",
    "Aditya_Pillai_Resume.pdf": "A long list of tools; six-month internship",
    "Harsh_Vardhan_Tiwari_Resume.pdf": "Five years over two employers; no ETL",
    "Sneha_Kapoor_Resume.pdf": "Four years; no ETL or Agile",
    "Rahul_Mehra_Resume.docx": "Tableau-first; no ETL, Power BI or Agile",
    "Divya_Iyer_Resume.pdf": "Power BI-centred; no Tableau, Statistics, A/B Testing or ETL",
    "Nikhil_Sharma_Resume.pdf": "Tableau-centred, shorter experience",
    "Farhan_Ali_Resume.pdf": "Ten-month gap between two jobs; both counted",
    "Lakshmi_Narayanan_Resume.docx": "Strong on SQL, ETL and Power BI; no Python or Statistics",
    "Gaurav_Pandey_Resume.pdf": "Operations reporting, light on analysis",
    "Shruti_Bansal_Resume.pdf": "No SQL, a core requirement",
    "Mohit_Rawat_Resume.pdf": "No work experience: projects and certificates only, a warning appears",
    "Jyoti_Parmar_Resume.pdf": "Nine years and a manager: more senior than the job asks",
    "Varun_Reddy_Resume.pdf": "A front-end developer",
    "Neha_Kulshreshtha_Resume.pdf": "An embedded engineer",
    "Arpit_Dubey_Resume.pdf": "Copies the job description's requirements and duties; about a year of experience",
    "Simran_Kaur_Resume.pdf": "A wall of tools and buzzwords; four-month internship",
}

semantic.warm_up()
assert semantic.status() == "ready", "the semantic model is not available"
jd = (UP / "Job4_Data_Analyst_JD.txt").read_text(encoding="utf-8")
req = parse_job_description(jd)
min_years, need = req["min_experience_years"], RANK[req["education_level"]]
total = lambda s, e, d, t: round(0.4 * s + 0.25 * e + 0.15 * d + 0.2 * t)  # noqa: E731

rows = []
for filename, kind, _doc in RESUMES:
    r = analyze((UP / filename).read_bytes(), filename, jd, req["skills"], {"skills": 0.6, "text": 0.4})
    years = r["total_experience_years"]
    exp = round(min((years or 0) / min_years, 1) * 100)
    have = RANK.get(r["highest_education"] or "none", 0)
    edu = 100 if have >= need else round(have / need * 100)
    rows.append(dict(file=filename, name=r["candidate_name"], kind=kind, matched=len(r["matched_skills"]), years=years, source=r["experience_source"], level=r["highest_education"],
                     lex=r["lexical_score"], sem=r["semantic_score"], text=r["text_score"], exp=exp, edu=edu, total=total(r["skill_score"], exp, edu, r["text_score"]),
                     skill=r["skill_score"], warnings=r["warnings"], note=NOTES.get(filename, "")))
rows.sort(key=lambda x: (-x["total"], -x["skill"]))
for i, x in enumerate(rows, 1):
    x["rank"] = i
assert all(x["level"] == "bachelor" for x in rows), "every Job4 candidate should read as a B.Tech (bachelor)"
assert all(x["name"] for x in rows)

with (UP / "ANSWER_KEY.csv").open("w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["expected_rank", "name", "file", "what_it_is", "skills_matched", "experience_years", "experience_score", "keyword_overlap", "meaning_match", "expected_total", "notes"])
    for x in rows:
        w.writerow([x["rank"], x["name"], x["file"], x["kind"], f"{x['matched']} of {len(req['skills'])}", x["years"], x["exp"], x["lex"], x["sem"], x["total"], x["note"]])

n = len(req["skills"])
tailored = [x for x in rows if x["kind"].startswith("TAILORED")]
L = [
    f"# Job4: Data Analyst ({len(rows)} résumés), answer key\n",
    "Expected result when the batch is uploaded to a job made from `Job4_Data_Analyst_JD.txt` with the default settings (weights 40 / 25 / 15 / 20, blind screening off, "
    "requirements filled in with **Extract requirements from description**). Totals should match to within 1 point. Checked through the real upload pipeline.\n",
    f"Extraction should find **{n} skills** ({', '.join(req['skills'])}), **{min_years}+ years** and a **bachelor's** minimum.\n",
    f"Every candidate holds a B.Tech. All are single-column documents with standard headings (Professional Summary, Core Skills, Professional Experience, Projects, Education, "
    f"Certifications) and selectable text. {sum(x['file'].endswith('.pdf') for x in rows)} are PDFs and {sum(x['file'].endswith('.docx') for x in rows)} are Word files. "
    "All names, employers, figures and phone numbers are invented; the phone numbers are random and may coincide with real ones, so do not call them.\n",
    "| # | Candidate | What it is | Skills | Years | Keywords | Meaning | Total | Notes |",
    "|---|---|---|---|---|---|---|---|---|",
]
for x in rows:
    flag = "**" if x["kind"].startswith("TAILORED") or x["rank"] == 1 else ""
    yrs = f"{x['years']} (stated)" if x["source"] == "stated in resume" else (x["years"] if x["years"] is not None else "none")
    note = x["note"] + ("; " if x["note"] and x["warnings"] else "") if False else x["note"]
    L.append(f"| {x['rank']} | {flag}{x['name']}{flag} | {x['kind']} | {x['matched']}/{n} | {yrs} | {x['lex']} | {x['sem']} | **{x['total']}** | {note} |")
L += [
    "",
    "## What to look for",
    "",
    "- **The best fit** (Ananya Deshmukh) ranks first with a clear gap. Strong fits follow in the order of skills covered; the manager with nine years (Jyoti Parmar) is a strong fit who is more senior than the job needs.",
    "- **Tailored résumés** (" + ", ".join(f"{x['name']}, rank {x['rank']}" for x in tailored) + "): the word-for-word ones have a keyword overlap near 100 and every skill, but under 1.5 years of experience. "
    "The keyword-stuffed ones list nearly every tool but have only an internship. A recruiter should treat these as flags, not strengths. "
    "Note that a word-for-word résumé can outrank genuine strong fits (Arpit Dubey is above Rohan Kulkarni and Meghna Rao): the keyword and meaning figures and the low experience score are what give it away.",
    "- **Edge cases:** no dated roles (Pooja Nair: years stated in the summary, one warning), no experience at all (Mohit Rawat: projects only, one warning), overlapping jobs (Karan Bhatia), a career gap (Farhan Ali), a fresher with internships (Ishita Menon), a career changer (Siddharth Joshi), Word files, and other date styles.",
    "- **Known limit:** experience counts total years, not relevant years, so unrelated-field candidates with several years (the testing, Java and embedded profiles) still earn full experience marks. They rank near the bottom because their skills and wording do not match.",
    "",
    "Regenerate this batch with `tests/data/make_job4.py` and this key with `tests/data/write_job4_key.py`.",
]
(UP / "ANSWER_KEY.md").write_text("\n".join(L) + "\n", encoding="utf-8")

print(f"{'#':>2} {'name':22} {'tier':38} skl  yrs  exp  lex  sem  TOTAL  warn")
for x in rows:
    print(f"{x['rank']:>2} {x['name'][:22]:22} {x['kind'][:38]:38} {x['matched']:>2}/{n} {str(x['years']):>5} {x['exp']:>4} {x['lex']:>4} {x['sem']:>4} {x['total']:>5}  {len(x['warnings'])}")
