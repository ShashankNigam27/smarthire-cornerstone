"""Writes the Job4 (Data Analyst) test batch: ten hand-written, ATS-friendly resumes, every candidate a B.Tech graduate.

    python make_job4.py <output folder>

Needs reportlab and python-docx (not part of the app). All people, employers, phone numbers and figures are invented; the
phone numbers are random and may coincide with real ones, so do not call them.

The ten candidates are written to cover the cases a screening tool has to handle:
a best fit, strong fits, a fresher, a career changer, a resume with no dates, a weak adjacent fit, a resume that copies the job
description, and one stuffed with keywords. uploads/Job4/ANSWER_KEY.md lists what each one is and the score the app gives.
"""

import sys
from pathlib import Path
from xml.sax.saxutils import escape

DASH = "–"


def role(title, company, start, end, bullets):
    return ("role", f"{title}, {company}, {start} {DASH} {end}", bullets)


def role_undated(title, company, bullets):
    return ("role", f"{title}, {company}", bullets)


def skills(*groups):
    return [("p", f"{label}: {', '.join(items)}") for label, items in groups]


def doc(name, contact, summary, skill_lines, experience, projects, education, certs=None):
    sections = [("PROFESSIONAL SUMMARY", [("p", summary)]), ("CORE SKILLS", skill_lines)]
    if experience:
        sections.append(("PROFESSIONAL EXPERIENCE", experience))
    if projects:
        sections.append(("PROJECTS", [("b", p) for p in projects]))
    sections.append(("EDUCATION", [("p", line) for line in education]))
    if certs:
        sections.append(("CERTIFICATIONS", [("b", c) for c in certs]))
    return {"name": name, "contact": contact, "sections": sections}


RESUMES = [
    # 1. Best fit: every requirement, six years, top institute.
    (
        "Ananya_Deshmukh_Resume.pdf",
        "best fit",
        doc(
            "Ananya Deshmukh",
            "Pune, Maharashtra | +91 98230 41756 | ananya.deshmukh@example.com | linkedin.com/in/ananya-deshmukh-analytics",
            "Senior Data Analyst with 6 years of experience turning lending and retail data into decisions. Owns reporting, experimentation and data quality for product and finance teams, and is known for explaining results clearly to non-technical stakeholders.",
            skills(
                ("Querying and data", ["SQL (PostgreSQL, MySQL)", "ETL", "Airflow"]),
                ("Analysis", ["Python", "Pandas", "NumPy", "Statistics", "A/B Testing"]),
                ("Reporting", ["Power BI", "Tableau", "Excel", "Data Visualization"]),
                ("Ways of working", ["Agile", "Stakeholder Management", "Jira"]),
            ),
            [
                role("Senior Data Analyst", "Lumen Analytics", "Apr 2022", "Present", [
                    "Own the reporting layer for a lending product used by 1.2 million customers, covering 40 dashboards in Power BI and Tableau.",
                    "Designed and analysed 28 A/B testing experiments with sound Statistics; two winning changes lifted loan application completion by 9%.",
                    "Rebuilt the ETL pipeline in Airflow and Python, cutting the daily refresh from 3 hours to 25 minutes.",
                    "Wrote complex SQL on PostgreSQL to model customer cohorts, repayment behaviour and churn.",
                    "Present monthly findings to the leadership team and recommend next steps in plain language.",
                    "Mentor two junior analysts and run a weekly review of queries and charts in an Agile team.",
                ]),
                role("Data Analyst", "Meridian Retail Tech", "Jul 2020", "Mar 2022", [
                    "Built Excel and Power BI reports for 120 stores that replaced a manual process worth 15 hours a week.",
                    "Cleaned and analysed sales data with Python and Pandas, and automated the weekly pricing report.",
                    "Created a Tableau dashboard for the category team that was adopted by four regional managers.",
                    "Validated data with SQL checks and reduced reporting errors by 70%.",
                ]),
            ],
            [
                "Customer churn model: SQL features, Pandas analysis and a Data Visualization story for the retention team (Python, Tableau).",
                "Experiment toolkit: reusable Python package for sample size, significance tests and confidence intervals.",
            ],
            ["B.Tech Computer Science and Engineering, Indian Institute of Technology Indore, 2020", "CGPA 8.7/10"],
            ["Microsoft Certified: Power BI Data Analyst Associate", "Google Data Analytics Professional Certificate"],
        ),
    ),
    # 2. Strong fit: four years, ten of eleven skills (no Tableau).
    (
        "Rohan_Kulkarni_Resume.pdf",
        "strong fit",
        doc(
            "Rohan Kulkarni",
            "Bhopal, Madhya Pradesh | +91 70099 28341 | rohan.kulkarni@example.com | github.com/rohankulkarni-data",
            "Data Analyst with 4 years of experience in e-commerce analytics. Combines strong SQL and Python with practical Statistics to answer product questions quickly.",
            skills(
                ("Querying and data", ["SQL", "ETL"]),
                ("Analysis", ["Python", "Pandas", "Statistics", "A/B Testing"]),
                ("Reporting", ["Power BI", "Excel", "Data Visualization"]),
                ("Ways of working", ["Agile", "Jira"]),
            ),
            [
                role("Data Analyst", "Banyan Digital", "Jul 2022", "Present", [
                    "Analyse funnel and retention data for an app with 800 thousand monthly users using SQL and Pandas.",
                    "Run A/B testing for checkout changes and report results with confidence intervals.",
                    "Build Power BI dashboards that product managers check every morning.",
                    "Maintain ETL jobs that load order and payment data into the reporting tables.",
                    "Work with the engineering team in two-week Agile sprints.",
                ]),
            ],
            ["Delivery time analysis: Python and Pandas study of 200 thousand orders that found two slow warehouses."],
            ["B.Tech Information Technology, Maulana Azad National Institute of Technology, Bhopal, 2022", "CGPA 8.2/10"],
            ["Google Data Analytics Professional Certificate"],
        ),
    ),
    # 3. Strong fit, Word file, MM/YYYY dates and "till date".
    (
        "Meghna_Rao_Resume.docx",
        "strong fit (Word, other date style)",
        doc(
            "Meghna Rao",
            "Hyderabad, Telangana | +91 94410 77263 | meghna.rao@example.com | linkedin.com/in/meghnarao",
            "Business Intelligence Analyst with 3 years of experience in telecom reporting. Builds reliable dashboards in Power BI and Tableau and backs them with careful SQL.",
            skills(
                ("Querying and data", ["SQL", "Excel"]),
                ("Analysis", ["Python", "Pandas", "Statistics", "A/B Testing"]),
                ("Reporting", ["Power BI", "Tableau", "Data Visualization"]),
            ),
            [
                role("Business Intelligence Analyst", "Cobalt Works", "08/2023", "till date", [
                    "Maintain 25 Power BI and Tableau dashboards on network quality and customer complaints.",
                    "Use SQL and Python to find the causes of dropped calls across 18 cities.",
                    "Test price-plan changes with A/B testing and summarise the Statistics for the commercial team.",
                    "Automate month-end Excel packs, saving the team about 10 hours a month.",
                ]),
            ],
            ["Complaint trend tracker: Pandas pipeline and Tableau Data Visualization of 150 thousand tickets."],
            ["B.Tech Electronics and Communication Engineering, Vellore Institute of Technology, Vellore, 2023", "CGPA 8.4/10"],
            ["Microsoft Certified: Power BI Data Analyst Associate"],
        ),
    ),
    # 4. Good fit with overlapping freelance work; a mechanical engineer who moved into analytics.
    (
        "Karan_Bhatia_Resume.pdf",
        "good fit (overlapping jobs)",
        doc(
            "Karan Bhatia",
            "Ahmedabad, Gujarat | +91 88660 15902 | karan.bhatia@example.com | github.com/karanbhatia-analytics",
            "Analyst with 3 years of experience who moved from manufacturing operations into data. Strong in Excel, SQL and Power BI, and building up Python and Statistics.",
            skills(
                ("Querying and data", ["SQL", "Excel"]),
                ("Analysis", ["Python", "Pandas", "Statistics"]),
                ("Reporting", ["Power BI", "Data Visualization"]),
            ),
            [
                role("Operations Data Analyst", "Zenith Infotech", "Aug 2023", "Present", [
                    "Track yield, downtime and quality figures for 6 production lines using SQL and Excel.",
                    "Created Power BI dashboards that cut the weekly review meeting from 90 to 40 minutes.",
                    "Use Python and Pandas to clean machine logs and apply basic Statistics to spot drift.",
                ]),
                role("Freelance Data Analyst", "Self-employed", "Jan 2024", "Present", [
                    "Prepare Excel and Power BI reports for 3 small retail clients.",
                ]),
                role("Production Engineer", "Vantage Apps Hardware", "Jul 2022", "Jul 2023", [
                    "Supported daily production planning and kept shift reports in Excel.",
                ]),
            ],
            ["Energy use study: Pandas analysis and Data Visualization of a year of plant meter data."],
            ["B.Tech Mechanical Engineering, Nirma University, Ahmedabad, 2022", "CGPA 7.9/10"],
            None,
        ),
    ),
    # 5. Fresher: short experience (internships) but strong projects.
    (
        "Ishita_Menon_Resume.docx",
        "fresher (internships and projects)",
        doc(
            "Ishita Menon",
            "Chennai, Tamil Nadu | +91 97890 33415 | ishita.menon@example.com | github.com/ishitamenon-data",
            "Recent B.Tech graduate in Artificial Intelligence and Data Science with two data internships and a junior analyst role. Eager to grow in a team that values clear analysis.",
            skills(
                ("Querying and data", ["SQL", "Excel", "ETL"]),
                ("Analysis", ["Python", "Pandas", "Statistics"]),
                ("Reporting", ["Power BI", "Data Visualization"]),
            ),
            [
                role("Junior Data Analyst", "Aster Data", "Aug 2026", "Present", [
                    "Prepare weekly sales reports in Excel and Power BI for the regional team.",
                ]),
                role("Data Analyst Intern", "Orbit Labs", "Jul 2025", "Dec 2025", [
                    "Wrote SQL queries and Pandas scripts to clean survey data for 5 thousand respondents.",
                    "Built a Power BI dashboard on support response times used in the monthly review.",
                ]),
                role("Data Science Intern", "Nimbus Systems", "Jan 2025", "Jun 2025", [
                    "Built a simple ETL job in Python that loaded daily files into a MySQL table.",
                    "Applied Statistics to compare two campaign groups and presented the result to the team.",
                ]),
            ],
            [
                "Bike-share demand analysis: Python, Pandas and Data Visualization of 1 million trips, with a written summary.",
                "Hospital wait-time dashboard in Power BI built from a public dataset.",
            ],
            ["B.Tech Artificial Intelligence and Data Science, Anna University, Chennai, 2026", "CGPA 8.9/10"],
            ["Google Data Analytics Professional Certificate"],
        ),
    ),
    # 6. Career changer: five years of software testing, a few shared skills.
    (
        "Siddharth_Joshi_Resume.pdf",
        "career changer (five years in QA)",
        doc(
            "Siddharth Joshi",
            "Noida, Uttar Pradesh | +91 99580 62874 | siddharth.joshi@example.com | linkedin.com/in/siddharthjoshi-qa",
            "QA Engineer with 5 years of experience in test automation, now moving towards data analysis. Comfortable with SQL, Excel and Python, and used to working in Agile teams.",
            skills(
                ("Testing", ["Test automation", "Selenium", "API testing", "Jira"]),
                ("Data", ["SQL", "Excel", "Python"]),
                ("Ways of working", ["Agile", "Scrum"]),
            ),
            [
                role("Senior QA Engineer", "Kestrel Software", "Jun 2021", "Present", [
                    "Lead testing for a billing product and write SQL checks to verify invoice data.",
                    "Automated 400 regression tests in Python and reduced release testing time by 60%.",
                    "Report defect trends to the product owner in a weekly Excel summary.",
                    "Work in two-week Agile sprints with developers and business analysts.",
                ]),
            ],
            ["Test results tracker: Python script that loads test runs into a database and charts failures by module."],
            ["B.Tech Computer Science and Engineering, Jaypee Institute of Information Technology, Noida, 2021", "CGPA 7.6/10"],
            ["ISTQB Certified Tester Foundation Level"],
        ),
    ),
    # 7. No dates anywhere: experience is only stated in the summary.
    (
        "Pooja_Nair_Resume.pdf",
        "no dates (years only stated)",
        doc(
            "Pooja Nair",
            "Jaipur, Rajasthan | +91 63770 50129 | pooja.nair@example.com | linkedin.com/in/poojanair-mis",
            "MIS Executive with 3 years of experience in sales reporting for a logistics company. Skilled in Excel and SQL, and learning Power BI.",
            skills(
                ("Reporting", ["Excel", "Power BI", "Data Visualization"]),
                ("Data", ["SQL", "Statistics"]),
            ),
            [
                role_undated("MIS Executive", "Meridian Logistics", [
                    "Prepared daily and monthly sales and delivery reports in Excel for the regional heads.",
                    "Used SQL to pull shipment data and checked it against billing records.",
                    "Built two Power BI dashboards on delivery delays and customer complaints.",
                    "Applied basic Statistics to forecast monthly shipment volumes.",
                ]),
            ],
            None,
            ["B.Tech Electrical Engineering, Rajiv Gandhi Technical University, Bhopal, 2022", "CGPA 7.4/10"],
            None,
        ),
    ),
    # 8. Weak: a Java developer with a few shared skills.
    (
        "Vikrant_Chauhan_Resume.pdf",
        "weak fit (backend developer)",
        doc(
            "Vikrant Chauhan",
            "Indore, Madhya Pradesh | +91 79870 24468 | vikrant.chauhan@example.com | github.com/vikrantchauhan-dev",
            "Software Developer with 3 years of experience building Java services. Works with SQL databases every day and writes Python for small tools.",
            skills(
                ("Languages", ["Java", "Python", "SQL"]),
                ("Backend", ["Spring Boot", "REST APIs", "Microservices"]),
                ("Tools", ["Git", "Docker", "Agile", "Jira"]),
            ),
            [
                role("Software Developer", "Quillon Systems", "Aug 2023", "Present", [
                    "Build REST APIs in Java and Spring Boot for an insurance claims platform.",
                    "Tune SQL queries and design tables in PostgreSQL for the claims service.",
                    "Write Python scripts to move data between internal systems.",
                    "Work in two-week Agile sprints and review pull requests.",
                ]),
            ],
            ["Library management system: Spring Boot service with a MySQL database and a simple web front end."],
            ["B.Tech Computer Science and Engineering, Shri Govindram Seksaria Institute of Technology and Science, Indore, 2023", "CGPA 7.8/10"],
            None,
        ),
    ),
    # 9. Tailored: copies the job description's own sentences; little experience.
    (
        "Tanvi_Saxena_Resume.pdf",
        "TAILORED: copies the job description",
        doc(
            "Tanvi Saxena",
            "Lucknow, Uttar Pradesh | +91 82990 37751 | tanvi.saxena@example.com | linkedin.com/in/tanvisaxena",
            "Data Analyst who turns product and customer data into clear decisions for the business teams of a consumer lending platform in India. Strong SQL, Python, Pandas, Excel, Power BI, Tableau, Statistics, A/B Testing, ETL and Data Visualization skills, comfortable working with business stakeholders in an Agile team.",
            skills(
                ("Skills", ["SQL", "Python", "Pandas", "Excel", "Power BI", "Tableau", "Statistics", "A/B Testing", "ETL", "Data Visualization", "Agile"]),
            ),
            [
                role("Data Analyst", "Pivot Cloud", "Jan 2026", "Present", [
                    "Write clear, efficient SQL queries to pull and join data from the warehouse.",
                    "Clean and analyse data with Python and Pandas, and automate recurring reports.",
                    "Build dashboards and data visualization in Power BI and Tableau for product, operations and finance teams.",
                    "Prepare weekly and monthly reports in Excel for senior management.",
                    "Design and analyse A/B testing experiments, using sound Statistics to separate real effects from noise.",
                    "Maintain ETL pipelines that keep reporting tables accurate and on time.",
                    "Present findings to stakeholders and recommend the next step in plain language.",
                ]),
            ],
            None,
            ["B.Tech Computer Science and Engineering, Babu Banarasi Das University, Lucknow, 2025", "CGPA 7.1/10"],
            None,
        ),
    ),
    # 10. Keyword-stuffed: every required word plus many more, almost no experience.
    (
        "Aditya_Pillai_Resume.pdf",
        "TAILORED: keyword-stuffed",
        doc(
            "Aditya Pillai",
            "Kochi, Kerala | +91 90370 88612 | aditya.pillai@example.com | linkedin.com/in/adityapillai",
            "Passionate, results-driven, detail-oriented data analytics professional and team player.",
            skills(
                ("Analytics", ["SQL", "Python", "Pandas", "NumPy", "Excel", "Power BI", "Tableau", "Looker", "Statistics", "A/B Testing", "ETL", "Data Visualization", "Agile", "Data Warehousing"]),
                ("More", ["Machine Learning", "Deep Learning", "Spark", "Airflow", "Snowflake", "BigQuery", "Redshift", "Docker", "Git", "Scrum", "Jira", "Stakeholder Management"]),
            ),
            [
                role("Data Analytics Intern", "Aster Data", "Jan 2026", "Jun 2026", [
                    "Assisted the team with SQL, Python, Pandas, Excel, Power BI, Tableau, Statistics and A/B Testing tasks.",
                ]),
            ],
            None,
            ["B.Tech Electrical and Electronics Engineering, Cochin University of Science and Technology, Kochi, 2025", "CGPA 6.9/10"],
            None,
        ),
    ),
]


# ---------------------------------------------------------------------------------------------- the other fifteen
# Written as short specifications; the bullet lines are picked (seeded, so the same every run) from the pools below by tag.
# A bullet that is not a tag is used as written.
import random

POOL = {
    "sql": ["Write SQL queries to answer about {n} ad-hoc questions a month from the product and finance teams.", "Optimised slow SQL reports and cut their run time by {n}%.", "Join {m} source tables in SQL to build one clean view of the customer."],
    "python": ["Clean and reshape data with Python and Pandas and automate {m} recurring reports.", "Use Python and Pandas to analyse customer behaviour across {n} thousand accounts.", "Wrote Python scripts that replaced a manual weekly data pull."],
    "pbi": ["Build and maintain {m} Power BI dashboards used daily by the business teams.", "Created a Power BI report on collections performance that leadership now reviews every week."],
    "tab": ["Built {m} Tableau dashboards on sales and customer trends for regional managers.", "Moved the team's key reports to Tableau and trained {m} colleagues to use them."],
    "viz": ["Turned analysis into clear charts and a short written summary for non-technical readers.", "Designed Data Visualization standards (colours, labels, layout) that the team now follows."],
    "excel": ["Prepare weekly and monthly Excel reports with pivot tables and lookups for senior managers.", "Automated month-end Excel reporting and saved the team about {m} hours a month."],
    "ab": ["Designed and analysed {m} A/B testing experiments and recommended which changes to ship.", "Reported A/B testing results with confidence intervals so product managers could decide quickly."],
    "stats": ["Apply Statistics (hypothesis tests, regression) to separate real effects from noise.", "Used Statistics to forecast monthly demand within {m}% of actuals."],
    "etl": ["Maintain ETL pipelines that load {n} thousand records a day into the reporting tables.", "Rebuilt a slow ETL job and cut the nightly load from {m} hours to under one."],
    "stake": ["Present findings to stakeholders and agree the next step in plain language.", "Meet business owners every week to turn their questions into analyses."],
    "agile": ["Work in two-week Agile sprints with engineers and product managers.", "Plan and review analytics work in an Agile team using Jira."],
    "web": ["Build responsive React front ends for a customer portal used by {n} thousand people.", "Write unit tests for UI components and fix {m} reported bugs a sprint.", "Connect screens to REST APIs and handle loading and error states."],
    "embedded": ["Write C firmware for sensor boards and debug it with oscilloscopes and logic analysers.", "Test {m} hardware revisions and document the results in Excel.", "Reduced boot time of a controller board by {n}%."],
    "research": ["Run customer surveys with {n} hundred respondents and summarise the results for brand teams.", "Track competitor pricing in Excel and report changes every month."],
    "ops": ["Track delivery times, costs and errors for {m} warehouses and report them to the regional head.", "Prepare daily operations reports in Excel and flag delays early."],
    "bi": ["Design star-schema reporting tables and keep them accurate and on time.", "Build Power BI models and reports on top of the data warehouse for {m} departments."],
    "senior": ["Lead a team of {m} analysts and review their queries, charts and conclusions.", "Set the analytics roadmap with the heads of product and finance.", "Present quarterly results to the executive team and answer questions on method."],
}


def _fill(tag, rng):
    t = POOL.get(tag)
    if t is None:
        return tag
    return rng.choice(t).format(n=rng.randint(12, 90), m=rng.randint(3, 25))


def build_role(rng, title, company, start, end, items, verb_present=True):
    return role(title, company, start, end, [_fill(i, rng) for i in items])


def contact(rng, city, handle, kind="linkedin.com/in", email=None):
    phone = f"+91 {rng.randint(6, 9)}{rng.randint(1000, 9999)} {rng.randint(10000, 99999)}"
    return f"{city} | {phone} | {email} | {kind}/{handle}"


def persona(seed, name, city, handle, summary, skill_groups, roles, projects, edu, certs=None, link="linkedin.com/in"):
    rng = random.Random(seed)
    email = f"{name.lower().replace(' ', '.')}@example.com"
    built = [build_role(rng, *r) for r in roles]
    return doc(name, contact(rng, city, handle, link, email), summary, skills(*skill_groups), built, projects, edu, certs)


def L(label, *items):
    return (label, list(items))


EXTRA = [
    # 11. Strong: five years across two employers, no ETL.
    ("Harsh_Vardhan_Tiwari_Resume.pdf", "strong fit", persona(
        11, "Harsh Vardhan Tiwari", "Delhi, Delhi", "harshvardhan-tiwari-data",
        "Data Analyst with 5 years of experience in fintech and insurance analytics. Reliable with SQL, Python and Tableau, and used to explaining results to senior managers.",
        [L("Querying and data", "SQL", "Excel"), L("Analysis", "Python", "Pandas", "Statistics", "A/B Testing"), L("Reporting", "Tableau", "Power BI", "Data Visualization"), L("Ways of working", "Agile", "Stakeholder Management")],
        [("Data Analyst", "Pivot Cloud", "Aug 2023", "Present", ["sql", "python", "tab", "ab", "stake"]),
         ("Associate Analyst", "Lumen Analytics", "Aug 2021", "Jul 2023", ["sql", "excel", "pbi", "stats"])],
        ["Claims leakage study: SQL and Pandas analysis of 300 thousand claims that found three recurring errors."],
        ["B.Tech Computer Science and Engineering, Delhi Technological University, Delhi, 2021", "CGPA 8.3/10"],
        ["Tableau Desktop Specialist"])),
    # 12. Strong: four years, no ETL or Agile.
    ("Sneha_Kapoor_Resume.pdf", "strong fit", persona(
        12, "Sneha Kapoor", "Gurugram, Haryana", "snehakapoor-analytics",
        "Product Analyst with 4 years of experience in subscription businesses. Strong in experimentation and retention analysis.",
        [L("Querying and data", "SQL", "Excel"), L("Analysis", "Python", "Pandas", "Statistics", "A/B Testing"), L("Reporting", "Power BI", "Tableau", "Data Visualization")],
        [("Product Analyst", "Kestrel Software", "Sep 2022", "Present", ["sql", "python", "ab", "stats", "pbi", "viz"])],
        ["Subscription churn drivers: Python and Pandas study with a Tableau Data Visualization for the growth team."],
        ["B.Tech Information Technology, Manipal Institute of Technology, Manipal, 2022", "CGPA 8.5/10"],
        ["Google Data Analytics Professional Certificate"])),
    # 13. Strong, Word file: Tableau-first analyst, three and a half years.
    ("Rahul_Mehra_Resume.docx", "strong fit (Word)", persona(
        13, "Rahul Mehra", "Warangal, Telangana", "rahulmehra-data",
        "Analyst with 3 years of experience in healthcare operations. Builds Tableau dashboards and backs every number with SQL and Statistics.",
        [L("Querying and data", "SQL", "Excel"), L("Analysis", "Python", "Pandas", "Statistics", "A/B Testing"), L("Reporting", "Tableau", "Data Visualization")],
        [("Healthcare Data Analyst", "Aster Data", "Mar 2023", "Present", ["sql", "tab", "stats", "ab", "python"])],
        ["Appointment no-show analysis: SQL, Pandas and a Tableau Data Visualization of 400 thousand bookings."],
        ["B.Tech Electronics and Communication Engineering, National Institute of Technology Warangal, 2023", "CGPA 8.1/10"],
        None)),
    # 14. Good: three years, Power BI-centred, Agile.
    ("Divya_Iyer_Resume.pdf", "good fit", persona(
        14, "Divya Iyer", "Chennai, Tamil Nadu", "divyaiyer-analyst",
        "Data Analyst with 3 years of experience in retail reporting. Strong with Power BI and Excel, working on deeper Python analysis.",
        [L("Querying and data", "SQL", "Excel"), L("Analysis", "Python", "Pandas"), L("Reporting", "Power BI", "Data Visualization"), L("Ways of working", "Agile")],
        [("Data Analyst", "Banyan Digital", "Aug 2023", "Present", ["sql", "pbi", "excel", "python", "agile"])],
        ["Store footfall report: Pandas cleaning and Power BI Data Visualization for 60 stores."],
        ["B.Tech Computer Science and Engineering, SRM Institute of Science and Technology, Chennai, 2023", "CGPA 8.0/10"],
        None)),
    # 15. Good: Tableau-first, shorter experience.
    ("Nikhil_Sharma_Resume.pdf", "good fit", persona(
        15, "Nikhil Sharma", "Patiala, Punjab", "nikhilsharma-data",
        "Analyst with 2 years of experience in logistics reporting. Comfortable with SQL and Tableau, building Python and Statistics skills.",
        [L("Querying and data", "SQL", "Excel"), L("Analysis", "Python", "Statistics"), L("Reporting", "Tableau", "Data Visualization")],
        [("Reporting Analyst", "Meridian Tech", "Jan 2024", "Present", ["sql", "tab", "excel", "stats"])],
        ["Route delay analysis: SQL and Python study of delivery times with Tableau charts."],
        ["B.Tech Information Technology, Thapar Institute of Engineering and Technology, Patiala, 2023", "CGPA 7.9/10"],
        None)),
    # 16. Good: a ten-month gap between two jobs.
    ("Farhan_Ali_Resume.pdf", "good fit (career gap)", persona(
        16, "Farhan Ali", "Aligarh, Uttar Pradesh", "farhanali-analyst",
        "Data Analyst with 4 years of experience in two stints, returning to analytics in 2024 after a break for family reasons. Strong SQL and Excel with working Python and Power BI.",
        [L("Querying and data", "SQL", "Excel"), L("Analysis", "Python", "Pandas", "Statistics"), L("Reporting", "Power BI", "Data Visualization")],
        [("Data Analyst", "Cobalt Works", "Jan 2024", "Present", ["sql", "pbi", "python", "excel"]),
         ("Junior Data Analyst", "Zenith Infotech", "Jun 2021", "Feb 2023", ["sql", "excel", "stats"])],
        ["Fee collection dashboard: SQL and Power BI for a college finance office."],
        ["B.Tech Computer Engineering, Zakir Husain College of Engineering and Technology, Aligarh Muslim University, 2021", "CGPA 7.7/10"],
        None)),
    # 17. Partial: BI developer, strong on SQL, ETL and Power BI, nothing in Python or Statistics.
    ("Lakshmi_Narayanan_Resume.docx", "partial fit (BI developer, Word)", persona(
        17, "Lakshmi Narayanan", "Chennai, Tamil Nadu", "lakshminarayanan-bi",
        "Business Intelligence Developer with 3 years of experience in data warehousing and reporting.",
        [L("Querying and data", "SQL", "ETL", "Data Warehousing", "Excel"), L("Reporting", "Power BI", "Data Visualization"), L("Ways of working", "Agile")],
        [("BI Developer", "Quillon Systems", "Jul 2023", "Present", ["bi", "etl", "sql", "pbi", "agile"])],
        None,
        ["B.Tech Information Technology, College of Engineering Guindy, Anna University, Chennai, 2023", "CGPA 8.2/10"],
        ["Microsoft Certified: Power BI Data Analyst Associate"])),
    # 18. Partial: operations analyst.
    ("Gaurav_Pandey_Resume.pdf", "partial fit", persona(
        18, "Gaurav Pandey", "Ranchi, Jharkhand", "gauravpandey-ops",
        "Operations Analyst with 2 years of experience in supply chain reporting. Strong in Excel, learning SQL and dashboards.",
        [L("Reporting", "Excel", "Power BI", "Data Visualization"), L("Data", "SQL", "Statistics")],
        [("Operations Analyst", "Vantage Apps", "Jul 2024", "Present", ["ops", "excel", "pbi", "sql"])],
        None,
        ["B.Tech Production and Industrial Engineering, Birla Institute of Technology, Mesra, 2024", "CGPA 7.5/10"],
        None)),
    # 19. Partial: market research analyst with no SQL.
    ("Shruti_Bansal_Resume.pdf", "partial fit (no SQL)", persona(
        19, "Shruti Bansal", "Mumbai, Maharashtra", "shrutibansal-research",
        "Market Research Analyst with 2 years of experience in consumer surveys and pricing studies. Strong with Excel, Tableau and Statistics.",
        [L("Analysis", "Excel", "Statistics", "A/B Testing", "Python"), L("Reporting", "Tableau", "Data Visualization")],
        [("Market Research Analyst", "Nimbus Systems", "Mar 2024", "Present", ["research", "stats", "ab", "tab", "excel"])],
        None,
        ["B.Tech Chemical Engineering, Institute of Chemical Technology, Mumbai, 2024", "CGPA 8.0/10"],
        None)),
    # 20. Fresher with no experience at all: projects and certificates only.
    ("Mohit_Rawat_Resume.pdf", "fresher (no experience)", persona(
        20, "Mohit Rawat", "Dehradun, Uttarakhand", "mohitrawat-data",
        "Recent B.Tech graduate looking for a first role as a Data Analyst. Completed three data projects and two online certifications.",
        [L("Querying and data", "SQL", "Excel"), L("Analysis", "Python", "Pandas", "Statistics"), L("Reporting", "Power BI", "Data Visualization")],
        [],
        ["Student results analysis: Python and Pandas study of 5 thousand exam records with a Power BI report.",
         "Movie ratings explorer: SQL queries and Data Visualization on a public dataset.",
         "Weather trends: Statistics and Pandas on ten years of daily readings."],
        ["B.Tech Computer Science and Engineering, Graphic Era University, Dehradun, 2026", "CGPA 8.4/10"],
        ["Google Data Analytics Professional Certificate", "Microsoft Excel Associate Certificate"])),
    # 21. Overqualified: nine years, a manager.
    ("Jyoti_Parmar_Resume.pdf", "strong fit (overqualified manager)", persona(
        21, "Jyoti Parmar", "Mumbai, Maharashtra", "jyotiparmar-analytics",
        "Analytics Manager with 9 years of experience leading reporting and experimentation for banking and e-commerce teams. Hands-on with SQL and Python and comfortable setting direction.",
        [L("Querying and data", "SQL", "ETL", "Excel"), L("Analysis", "Python", "Statistics", "A/B Testing"), L("Reporting", "Power BI", "Tableau", "Data Visualization"), L("Leadership", "Stakeholder Management", "Agile")],
        [("Analytics Manager", "Lumen Analytics", "Apr 2022", "Present", ["senior", "ab", "stake", "agile"]),
         ("Senior Data Analyst", "Meridian Retail Tech", "Jun 2019", "Mar 2022", ["sql", "tab", "stats", "etl"]),
         ("Data Analyst", "Orbit Labs", "Jul 2017", "May 2019", ["sql", "excel", "pbi"])],
        None,
        ["B.Tech Electrical Engineering, Indian Institute of Technology Roorkee, 2017", "CGPA 8.0/10"],
        None)),
    # 22. Weak: front-end developer.
    ("Varun_Reddy_Resume.pdf", "weak fit (web developer)", persona(
        22, "Varun Reddy", "Hyderabad, Telangana", "varunreddy-dev",
        "Front-end Developer with 2 years of experience building React applications. Writes SQL for simple reports and works in Agile teams.",
        [L("Front end", "JavaScript", "React", "HTML", "CSS"), L("Other", "SQL", "Git", "Agile")],
        [("Front-end Developer", "Banyan Digital", "Jul 2024", "Present", ["web", "agile"])],
        ["Expense tracker: React app with a simple SQL backend."],
        ["B.Tech Computer Science and Engineering, Jawaharlal Nehru Technological University, Hyderabad, 2024", "CGPA 7.3/10"],
        None, link="github.com")),
    # 23. Weak: embedded engineer.
    ("Neha_Kulshreshtha_Resume.pdf", "weak fit (embedded engineer)", persona(
        23, "Neha Kulshreshtha", "Gwalior, Madhya Pradesh", "nehakulshreshtha-embedded",
        "Embedded Systems Engineer with 4 years of experience in firmware and hardware testing. Uses Python and Excel for test reports.",
        [L("Embedded", "C", "Embedded Linux", "RTOS"), L("Other", "Python", "Excel")],
        [("Embedded Systems Engineer", "Aster Data Devices", "Jul 2022", "Present", ["embedded"])],
        ["Motor controller board: C firmware and a Python script for automated bench tests."],
        ["B.Tech Electronics and Communication Engineering, Madhav Institute of Technology and Science, Gwalior, 2022", "CGPA 7.9/10"],
        None)),
    # 24. Tailored: copies the requirements and duties of the job description.
    ("Arpit_Dubey_Resume.pdf", "TAILORED: copies the job description", doc(
        "Arpit Dubey",
        "Kanpur, Uttar Pradesh | +91 77050 19364 | arpit.dubey@example.com | linkedin.com/in/arpitdubey",
        "Data Analyst with 2+ years of experience in an analytics or data analyst role. Strong SQL, Python, Pandas, Excel, Power BI, Tableau, Statistics, A/B Testing, ETL and Data Visualization skills. Comfortable working with business stakeholders in an Agile team.",
        skills(("Skills", ["SQL", "Python", "Pandas", "Excel", "Power BI", "Tableau", "Statistics", "A/B Testing", "ETL", "Data Visualization", "Agile"])),
        [role("Data Analyst Trainee", "Cobalt Works", "Jul 2025", "Present", [
            "Write clear, efficient SQL queries to pull and join data from our warehouse.",
            "Clean and analyse data with Python and Pandas, and automate recurring reports.",
            "Build dashboards and data visualization in Power BI and Tableau for product, operations and finance teams.",
            "Prepare weekly and monthly reports in Excel for senior management.",
            "Design and analyse A/B testing experiments, using sound Statistics to separate real effects from noise.",
            "Maintain ETL pipelines that keep our reporting tables accurate and on time.",
            "Present findings to stakeholders and recommend the next step in plain language.",
        ])],
        None,
        ["B.Tech Computer Science and Engineering, Harcourt Butler Technical University, Kanpur, 2025", "CGPA 7.2/10"],
        None)),
    # 25. Keyword-stuffed: a wall of tools and buzzwords, a four-month internship.
    ("Simran_Kaur_Resume.pdf", "TAILORED: keyword-stuffed", doc(
        "Simran Kaur",
        "Chandigarh, Chandigarh | +91 98760 52283 | simran.kaur@example.com | linkedin.com/in/simrankaur-data",
        "Data analyst skilled in SQL, Python, Pandas, Excel, Power BI, Tableau, Statistics, A/B Testing, ETL, Data Visualization and Agile. Hardworking, motivated, dynamic and a quick learner.",
        skills(
            ("Analytics", ["SQL", "Python", "Pandas", "NumPy", "Excel", "Power BI", "Tableau", "Looker", "Statistics", "A/B Testing", "ETL", "Data Visualization", "Agile", "Data Warehousing"]),
            ("More", ["Machine Learning", "Deep Learning", "NLP", "Spark", "Airflow", "dbt", "Snowflake", "BigQuery", "Redshift", "Docker", "Git", "Scrum", "Jira", "Stakeholder Management", "Problem Solving"]),
        ),
        [role("Analytics Intern", "Pivot Cloud", "Jun 2026", "Sep 2026", [
            "Supported the team on SQL, Python, Pandas, Excel, Power BI, Tableau, Statistics and A/B Testing work.",
        ])],
        None,
        ["B.Tech Information Technology, Punjab Engineering College, Chandigarh, 2026", "CGPA 7.0/10"],
        None)),
]
RESUMES.extend(EXTRA)


def render_pdf(d, path):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

    ink = "#111111"
    base = dict(fontName="Helvetica", fontSize=9.8, leading=13, textColor=ink)
    st = {
        "name": ParagraphStyle("name", fontName="Helvetica-Bold", fontSize=20, leading=24, textColor=ink, spaceAfter=2),
        "contact": ParagraphStyle("contact", fontName="Helvetica", fontSize=9.4, leading=12.5, textColor="#333333", spaceAfter=6),
        "h": ParagraphStyle("h", fontName="Helvetica-Bold", fontSize=10.6, leading=13, textColor=ink, spaceBefore=10, spaceAfter=1),
        "p": ParagraphStyle("p", spaceAfter=1.5, **base),
        "role": ParagraphStyle("role", fontName="Helvetica-Bold", fontSize=10, leading=13, textColor=ink, spaceBefore=5, spaceAfter=1),
        "b": ParagraphStyle("b", leftIndent=12, bulletIndent=2, spaceAfter=1.2, **base),
    }
    story = [Paragraph(escape(d["name"]), st["name"]), Paragraph(escape(d["contact"]), st["contact"])]
    for heading, items in d["sections"]:
        story.append(Paragraph(escape(heading), st["h"]))
        story.append(HRFlowable(width="100%", thickness=0.8, color=colors.HexColor("#444444"), spaceBefore=1, spaceAfter=4))
        for it in items:
            if it[0] == "p":
                story.append(Paragraph(escape(it[1]), st["p"]))
            elif it[0] == "b":
                story.append(Paragraph(escape(it[1]), st["b"], bulletText="•"))
            else:
                story.append(Paragraph(escape(it[1]), st["role"]))
                for b in it[2]:
                    story.append(Paragraph(escape(b), st["b"], bulletText="•"))
    story.append(Spacer(1, 2))
    SimpleDocTemplate(str(path), pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=15 * mm, bottomMargin=15 * mm, title=f"{d['name']} - Resume", author=d["name"]).build(story)


def render_docx(d, path):
    from docx import Document
    from docx.shared import Pt

    word = Document()
    word.styles["Normal"].font.name = "Calibri"
    word.styles["Normal"].font.size = Pt(10.5)

    def para(text, bold=False, size=None, after=2, before=0):
        p = word.add_paragraph()
        r = p.add_run(text)
        r.bold = bold
        if size:
            r.font.size = Pt(size)
        p.paragraph_format.space_after = Pt(after)
        p.paragraph_format.space_before = Pt(before)
        return p

    para(d["name"], True, 20, 2)
    para(d["contact"], False, 10, 6)
    for heading, items in d["sections"]:
        para(heading, True, 11.5, 3, 8)
        for it in items:
            if it[0] == "p":
                para(it[1])
            elif it[0] == "b":
                para("• " + it[1])
            else:
                para(it[1], True, None, 1, 4)
                for b in it[2]:
                    para("• " + b)
    word.save(str(path))


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for filename, _kind, d in RESUMES:
        path = out / filename
        (render_docx if filename.endswith(".docx") else render_pdf)(d, path)
    print(f"wrote {len(RESUMES)} resumes to {out}")


if __name__ == "__main__":
    main()
