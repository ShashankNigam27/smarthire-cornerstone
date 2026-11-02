"""Shared test setup. The semantic model is switched off so the suite is fast, offline and deterministic;
`test_semantic_integration.py` turns it on separately when the model is already on disk."""

import io
import os
import sys
from pathlib import Path

os.environ.setdefault("SBERT_ENABLED", "0")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pymupdf
import pytest
from docx import Document as Word

BACKEND_JD = """Backend Engineer

We are hiring a Backend Engineer to build and run REST APIs for our platform.

Requirements
- 3+ years of professional backend experience
- Strong Python, FastAPI and PostgreSQL
- Experience with Docker and AWS
- Bachelor's degree in Computer Science or a related field
"""


def resume_text(
    name="Asha Verma",
    summary="Backend engineer with 5 years of experience in Python, FastAPI and PostgreSQL.",
    skills="Python, FastAPI, PostgreSQL, Docker, AWS, Git",
    roles=(("Backend Engineer, Orbit Labs", "Jan 2020 - Dec 2024"),),
    education="B.Tech Computer Science, Indian Institute of Technology Indore, 2019",
    pronoun="she",
):
    lines = [name, "Indore, Madhya Pradesh | +91 98765 43210 | asha.verma@example.com", "Summary", summary, "Skills", skills, "Experience"]
    for title, dates in roles:
        lines += [f"{title}, {dates}", f"- Built services in production. {pronoun.capitalize()} led the migration."]
    lines += ["Education", education]
    return "\n".join(lines)


def make_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    y = 60
    for line in text.splitlines():
        if y > 780:
            page = doc.new_page()
            y = 60
        page.insert_text((50, y), line, fontsize=10)
        y += 14
    data = doc.tobytes()
    doc.close()
    return data


def make_docx(text: str) -> bytes:
    word = Word()
    for line in text.splitlines():
        word.add_paragraph(line)
    buf = io.BytesIO()
    word.save(buf)
    return buf.getvalue()


@pytest.fixture
def jd_text():
    return BACKEND_JD


@pytest.fixture
def pdf_bytes():
    return make_pdf(resume_text())


@pytest.fixture
def docx_bytes():
    return make_docx(resume_text())
