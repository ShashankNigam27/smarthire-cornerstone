"""Generates demo PDFs + a job description into ../sample-data (run with the ml-service venv)."""

from pathlib import Path

import pymupdf

OUT = Path(__file__).resolve().parent.parent / "sample-data"
OUT.mkdir(exist_ok=True)

JD = """Senior Data Analyst

We are looking for a Senior Data Analyst to own reporting and experimentation for our product teams.

Responsibilities
- Build and maintain dashboards in Power BI and communicate insights to stakeholders.
- Write complex SQL and Python (pandas) to analyse product and customer data.
- Design and analyse A/B tests, applying sound statistics.
- Own data pipelines orchestrated in Airflow and deployed with Docker.
- Partner with engineering and product managers in an Agile environment.

Requirements
- 4+ years of experience in analytics or data roles.
- Bachelor's degree in Computer Science, Statistics, or a related field.
- Strong Python, SQL, Power BI, Airflow, Docker, Statistics and A/B testing skills.
"""

RESUMES = {
    "James_Whitfield_Resume.pdf": """James Whitfield
Seattle, WA | j.whitfield@example.com

Summary
Senior analytics engineer with 8 years of experience building data pipelines and experimentation platforms.

Experience
Senior Analytics Engineer, Northwind Labs, 2019 - Present
- Built ETL pipelines in Python and SQL, orchestrated with Apache Airflow and deployed with Docker.
- Designed A/B testing frameworks and applied statistical analysis to product launches.
- Led a team of four analysts; partnered with product managers in an Agile process.
Data Analyst, Contoso Retail, 2016 - 2019
- Produced dashboards and reports, wrote complex SQL, and automated reporting with pandas.

Education
M.S. Computer Science, University of Washington, 2016

Skills
Python, SQL, Airflow, Docker, Statistics, A/B testing, pandas, Kubernetes, AWS, Git
""",
    "Grace_Lindqvist_Resume.pdf": """Grace Lindqvist
Boston, MA | grace.l@example.com

Summary
Data scientist with a PhD in statistics and 5 years of applied experience in experimentation and modelling.

Experience
Data Scientist, Harbor Analytics, 2020 - Present
- Ran A/B tests and statistical modelling for pricing decisions using Python and SQL.
- Built Power BI dashboards for executive stakeholders.
- Containerised model services with Docker.
Research Analyst, Boston University, 2018 - 2020
- Statistical analysis and forecasting on health data.

Education
PhD Statistics, Boston University, 2018

Skills
Python, SQL, Statistics, A/B testing, Docker, Power BI, scikit-learn, R Programming
""",
    "Robert_Hahn_Resume.pdf": """Robert Hahn
Philadelphia, PA | rob.hahn@example.com

Summary
Data analyst with 6 years of experience turning marketing and product data into decisions.

Experience
Senior Data Analyst, Brightline Media, 2018 - Present
- Built Power BI and Tableau dashboards; wrote SQL and Python for analysis.
- Designed and read out A/B tests with confidence intervals and statistical significance.
Data Analyst, City Partners, 2016 - 2018
- Weekly reporting in Excel and SQL.

Education
Bachelor of Science, Marketing and Communication, University of Pennsylvania, 2016

Skills
Python, SQL, Power BI, Tableau, Statistics, A/B testing, Excel
""",
    "Priya_Ramaswamy_Resume.pdf": """Priya Ramaswamy
Austin, TX | priya.r@example.com

Summary
Data analyst focused on pipelines and orchestration, 5 years of experience.

Experience
Data Analyst II, Lonestar Health, 2020 - Present
- Maintain Airflow DAGs and Docker based data pipelines; SQL and Python for transformations with dbt.
- Statistical analysis of clinical operations metrics.
Junior Analyst, Capital Data, 2018 - 2020
- Reporting and data cleaning in Python.

Education
M.S. Data Science, University of Texas at Austin, 2018

Skills
Python, SQL, Airflow, Docker, Statistics, dbt, Git
""",
    "Sofia_Alvarez_Resume.pdf": """Sofia Alvarez
Chicago, IL | sofia.alvarez@example.com

Summary
BI developer with 7 years of experience in reporting and dashboards.

Experience
BI Developer, Lakeshore Insurance, 2017 - Present
- Built Power BI dashboards and complex SQL reports for finance and operations.
- Ran A/B tests on campaign performance with basic statistics.
Reporting Analyst, Midwest Retail, 2015 - 2017
- Excel and SQL reporting.

Education
B.A. Economics, University of Chicago, 2015

Skills
SQL, Power BI, Excel, Statistics, A/B testing
""",
    "Elena_Vasquez_Resume.pdf": """Elena Vasquez
Miami, FL | elena.v@example.com

Summary
Junior analyst with 2 years of experience in reporting.

Experience
Junior Data Analyst, Coastal Logistics, 2023 - Present
- Weekly reports in Excel and SQL; a few dashboards in Power BI.
Intern, Sunshine Bank, 2022 - 2023
- Data entry and spreadsheet cleanup.

Education
B.S. Mathematics, Florida State University, 2022

Skills
SQL, Excel, Power BI
""",
    "Maria_Santos_Resume.pdf": """Maria Santos
Denver, CO | maria.santos@example.com | +1 (303) 555-0142

Summary
Data analyst with 4 years of experience in product analytics and experimentation.

Experience
Data Analyst, Acme Corp, 2021 - Present
- Built Power BI dashboards with SQL and Python. Maria Santos led the A/B testing programme.
- Applied statistics to product experiments and presented findings to stakeholders.

Education
B.S. Statistics, University of Colorado, 2020

Skills
Python, SQL, Power BI, Statistics, A/B testing
""",
    "Tom_Bradley_Resume.pdf": """Tom Bradley
Denver, CO | tom.bradley@example.com

Summary
Operations coordinator with 6 years of experience in retail logistics and customer service.

Experience
Operations Coordinator, Front Range Stores, 2019 - Present
- Scheduling, inventory counts and vendor communication.
- Prepared weekly sales summaries in Excel.
Customer Service Lead, Mile High Mart, 2016 - 2019
- Managed a team of eight and handled escalations.

Education
Diploma in Business Administration, Community College of Denver, 2016

Skills
Excel, Communication, Leadership, Scheduling
""",
}


def write_pdf(path: Path, text: str) -> None:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_textbox(pymupdf.Rect(54, 54, 558, 760), text, fontsize=10.5, fontname="helv")
    doc.save(path)
    doc.close()


for name, body in RESUMES.items():
    write_pdf(OUT / name, body)
(OUT / "job_description.txt").write_text(JD, encoding="utf-8")
print(f"Wrote {len(RESUMES)} resumes and job_description.txt to {OUT}")
