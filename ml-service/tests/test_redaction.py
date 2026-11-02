"""Blind screening (FR7): identity fields are removed from the scoring text, and swapping them changes nothing."""

from datetime import date

from analyzer import analyze
from redaction import redact_gender, redact_identity

from conftest import make_pdf, resume_text

WEIGHTS = {"skills": 0.6, "text": 0.4}
REQUIRED = ["Python", "FastAPI", "PostgreSQL", "Docker", "AWS"]
TODAY = date(2026, 6, 15)


def run(text, jd, blind):
    return analyze(make_pdf(text), "resume.pdf", jd, REQUIRED, WEIGHTS, blind, TODAY)


def test_identity_is_removed_from_scoring_text():
    text = resume_text()
    redacted, report = redact_identity(text, "Asha Verma", ["Indian Institute of Technology Indore"])
    assert "Asha" not in redacted and "Verma" not in redacted
    assert "asha.verma@example.com" not in redacted
    assert "98765" not in redacted
    assert "Indian Institute of Technology Indore" not in redacted
    assert {"name", "email", "phone", "institution"} <= set(report["excluded"])
    assert "FastAPI" in redacted  # skills survive


def test_gender_terms_are_neutralised():
    redacted, hits = redact_gender("She is a chairwoman. Her work shows he is careful.")
    assert hits >= 3
    for word in ("She", "Her", "he ", "chairwoman"):
        assert word not in redacted


def test_age_indicators_are_removed():
    redacted, report = redact_identity("Date of birth: 12 March 1998\nAged 27\nPython", None)
    assert "1998" not in redacted and "27" not in redacted
    assert "age" in report["excluded"]


def test_photo_is_reported_but_never_reaches_the_scorer():
    _text, report = redact_identity("Python", None, has_photo=True)
    assert "photo" in report["detected"]
    assert "photo" in report["excluded"]


def test_normal_mode_removes_nothing(jd_text):
    out = run(resume_text(), jd_text, blind=False)
    assert out["identity"]["excluded"] == []
    assert "asha.verma@example.com" in out["raw_text"]


def test_blind_mode_scoring_text_has_no_identity(jd_text):
    out = run(resume_text(), jd_text, blind=True)
    assert "asha.verma@example.com" not in out["raw_text"]
    assert "Asha" not in out["raw_text"]
    assert {"name", "email", "phone"} <= set(out["identity"]["excluded"])


def test_name_swap_gives_identical_scores_in_blind_mode(jd_text):
    """The PRD bias check: the same résumé under a different name, gender and school must score the same when blind."""
    a = resume_text(name="Asha Verma", pronoun="she", education="B.Tech Computer Science, Indian Institute of Technology Indore, 2019")
    b = resume_text(name="Rahul Mishra", pronoun="he", education="B.Tech Computer Science, Shri Vaishnav Vidyapeeth Institute, 2019")
    blind_a, blind_b = run(a, jd_text, True), run(b, jd_text, True)
    for key in ("skill_score", "lexical_score", "text_score", "overall_score", "total_experience_years", "highest_education"):
        assert blind_a[key] == blind_b[key], key
    assert blind_a["candidate_name"] != blind_b["candidate_name"]  # the name is still reported, just never scored
