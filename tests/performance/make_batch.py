"""Builds a batch of distinct, realistic-length synthetic resumes for the performance benchmark.

    python make_batch.py <output folder> [count] [seed]

Every resume is different text (random role mix, skills, employers, dates), so caches inside the scoring service cannot make the
benchmark look faster than real use. About 70% are PDFs and 30% Word files. All people, employers and phone numbers are invented.
Run it with the ml-service virtual environment (it needs pymupdf and python-docx).
"""

import io
import random
import sys
from pathlib import Path

import pymupdf
from docx import Document as Word

FIRST = ["Aarav", "Anaya", "Dhruv", "Ishita", "Kabir", "Meera", "Neel", "Pooja", "Rhea", "Samar", "Tanvi", "Vihaan", "Yash", "Zoya", "Aditya", "Bhavna", "Chirag", "Divya", "Eshan", "Farah"]
LAST = ["Agrawal", "Bhatt", "Chauhan", "Desai", "Gupta", "Iyer", "Joshi", "Kulkarni", "Malhotra", "Nair", "Oberoi", "Patel", "Rao", "Saxena", "Trivedi", "Verma"]
CITIES = ["Indore, Madhya Pradesh", "Bhopal, Madhya Pradesh", "Pune, Maharashtra", "Bengaluru, Karnataka", "Hyderabad, Telangana", "Noida, Uttar Pradesh", "Chennai, Tamil Nadu", "Jaipur, Rajasthan", "Ahmedabad, Gujarat", "Kolkata, West Bengal"]
COMPANIES = ["Orbit Labs", "Nimbus Systems", "Kestrel Software", "Banyan Digital", "Lumen Analytics", "Pivot Cloud", "Zenith Infotech", "Aster Data", "Cobalt Works", "Meridian Tech", "Vantage Apps", "Quillon Systems"]
INSTITUTES = ["Indian Institute of Technology Indore", "National Institute of Technology Bhopal", "Rajiv Gandhi Technical University, Bhopal", "Vellore Institute of Technology", "Savitribai Phule Pune University", "Delhi Technological University", "Manipal Institute of Technology", "Anna University, Chennai"]
DEGREES = ["B.Tech Computer Science", "B.E. Information Technology", "B.Tech Electronics and Communication", "BCA", "B.Sc Computer Science", "M.Tech Software Engineering", "MCA"]

DOMAINS = {
    "backend": {
        "titles": ["Backend Engineer", "Software Engineer", "Java Developer", "API Engineer"],
        "skills": ["Java", "Spring Boot", "REST APIs", "PostgreSQL", "MySQL", "Redis", "Kafka", "Docker", "AWS", "Git", "Linux", "Microservices", "CI/CD", "Python", "FastAPI"],
        "bullets": [
            "Designed and shipped REST APIs serving {n}k requests a day with p95 latency under {m} ms.",
            "Reduced database query time by {n}% through indexing and query rewrites in PostgreSQL.",
            "Built event-driven services on Kafka that processed {n}k messages per hour.",
            "Containerised services with Docker and automated deployments through a CI/CD pipeline.",
            "Introduced caching with Redis that cut average response time by {n}%.",
            "Wrote unit and integration tests that raised coverage from {m}% to {n}%.",
            "Mentored {m} junior engineers and led code reviews for the platform team.",
        ],
    },
    "data": {
        "titles": ["Data Scientist", "Machine Learning Engineer", "Data Analyst", "AI Engineer"],
        "skills": ["Python", "Machine Learning", "Deep Learning", "NLP", "PyTorch", "TensorFlow", "scikit-learn", "SQL", "Pandas", "Spark", "FastAPI", "Docker", "AWS", "Git", "Statistics"],
        "bullets": [
            "Trained and evaluated classification models that improved precision by {n}% over the previous baseline.",
            "Built an NLP pipeline for document classification across {n}k records.",
            "Deployed models behind FastAPI services running in Docker on AWS.",
            "Created dashboards and reports that helped teams act on {m} key metrics.",
            "Ran A/B tests and analysed results with sound statistics for {m} product changes.",
            "Cleaned and transformed {n} GB of data with Pandas and Spark.",
            "Documented experiments and presented findings to {m} stakeholders each quarter.",
        ],
    },
    "frontend": {
        "titles": ["Frontend Developer", "Web Developer", "UI Engineer", "Full Stack Developer"],
        "skills": ["JavaScript", "TypeScript", "React", "HTML", "CSS", "Node.js", "Git", "REST APIs", "Tailwind CSS", "Testing", "Agile"],
        "bullets": [
            "Built responsive interfaces in React and TypeScript used by {n}k people each month.",
            "Improved page load time by {n}% with code splitting and image optimisation.",
            "Worked with designers to turn mock-ups into accessible components.",
            "Wrote component tests that caught {m} regressions before release.",
            "Integrated REST APIs and handled loading and error states across {m} screens.",
        ],
    },
    "other": {
        "titles": ["Business Analyst", "QA Engineer", "Support Engineer", "Project Coordinator"],
        "skills": ["Excel", "SQL", "Agile", "Jira", "Testing", "Communication", "Documentation", "Problem Solving"],
        "bullets": [
            "Gathered requirements from {m} stakeholders and wrote clear user stories.",
            "Tested releases and logged {n} defects with steps to reproduce.",
            "Resolved {n} customer tickets a month with a {m}% satisfaction score.",
            "Prepared weekly reports for the management team.",
            "Coordinated delivery across {m} teams and kept the schedule on track.",
        ],
    },
}
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def build(rng: random.Random, index: int) -> tuple[str, str]:
    name = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
    domain = rng.choices(list(DOMAINS), weights=[4, 3, 2, 1])[0]
    d = DOMAINS[domain]
    skills = rng.sample(d["skills"], k=min(len(d["skills"]), rng.randint(7, 12)))
    year = 2026 - rng.randint(1, 9)
    roles = []
    for r in range(rng.randint(2, 4)):
        start_year = year
        length = rng.randint(1, 3)
        end_year = min(2026, start_year + length)
        roles.append((rng.choice(d["titles"]), rng.choice(COMPANIES), f"{rng.choice(MONTHS)} {start_year} - {'Present' if end_year >= 2026 and r == 0 else f'{rng.choice(MONTHS)} {end_year}'}"))
        year = end_year
    roles.reverse()
    lines = [name, f"{rng.choice(CITIES)} | +91 {rng.randint(6, 9)}{rng.randint(1000, 9999)} {rng.randint(10000, 99999)} | candidate{index:03d}@example.com", ""]
    lines += ["Summary", f"{rng.choice(d['titles'])} with {len(roles) + rng.randint(0, 5)} years of experience. {rng.choice(['Dependable and curious.', 'Comfortable owning work end to end.', 'Enjoys turning messy problems into simple systems.'])}", ""]
    lines += ["Skills", ", ".join(skills), "", "Experience"]
    for title, company, dates in roles:
        lines += [f"{title}, {company}, {dates}"]
        for b in rng.sample(d["bullets"], k=min(len(d["bullets"]), 4)):
            lines.append("- " + b.format(n=rng.randint(12, 90), m=rng.randint(3, 40)))
        lines.append("")
    lines += ["Projects"]
    for p in range(2):
        lines.append(f"- {rng.choice(['Inventory', 'Payments', 'Analytics', 'Booking', 'Notification', 'Search'])} {rng.choice(['service', 'platform', 'dashboard', 'pipeline'])}: built with {', '.join(rng.sample(skills, k=min(3, len(skills))))}.")
    lines += ["", "Education", f"{rng.choice(DEGREES)}, {rng.choice(INSTITUTES)}, {2026 - rng.randint(3, 12)}"]
    if rng.random() < 0.5:
        lines += ["", "Certifications", f"- {rng.choice(['AWS Certified Cloud Practitioner', 'Oracle Certified Java Associate', 'Google Data Analytics Certificate', 'Scrum Foundation Certificate'])}"]
    return name, "\n".join(lines)


def pdf_bytes(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    y = 55
    for line in text.splitlines():
        if y > 790:
            page = doc.new_page()
            y = 55
        page.insert_text((50, y), line, fontsize=10)
        y += 14
    data = doc.tobytes()
    doc.close()
    return data


def docx_bytes(text: str) -> bytes:
    word = Word()
    for line in text.splitlines():
        word.add_paragraph(line)
    buf = io.BytesIO()
    word.save(buf)
    return buf.getvalue()


def main() -> None:
    out = Path(sys.argv[1])
    count = int(sys.argv[2]) if len(sys.argv) > 2 else 100
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 20260101
    out.mkdir(parents=True, exist_ok=True)
    rng = random.Random(seed)
    for i in range(1, count + 1):
        _name, text = build(rng, i)
        if rng.random() < 0.7:
            (out / f"Candidate_{i:03d}_Resume.pdf").write_bytes(pdf_bytes(text))
        else:
            (out / f"Candidate_{i:03d}_Resume.docx").write_bytes(docx_bytes(text))
    print(f"wrote {count} resumes to {out}")


if __name__ == "__main__":
    main()
