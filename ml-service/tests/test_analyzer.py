from datetime import date

import pytest

from analyzer import analyze, extract_skills, match_required, text_similarity
from parsing import UnreadableResume

from conftest import make_docx, make_pdf, resume_text

WEIGHTS = {"skills": 0.6, "text": 0.4}
REQUIRED = ["Python", "FastAPI", "PostgreSQL", "Docker", "AWS"]
TODAY = date(2026, 6, 15)

WEAK = resume_text(
    name="Dev Patel",
    summary="Graphic designer with 3 years of experience in brand identity and print layouts.",
    skills="Photoshop, Illustrator, Brand identity, Print production",
    roles=(("Visual Designer, Pixel Studio", "Jan 2022 - Dec 2024"),),
    education="B.Des Visual Communication, St. Paul College, Bhopal, 2021",
)


def run(text, jd, required=REQUIRED, blind=False, kind="pdf"):
    data = make_pdf(text) if kind == "pdf" else make_docx(text)
    return analyze(data, f"resume.{kind}", jd, required, WEIGHTS, blind, TODAY)


def test_full_skill_match(jd_text):
    out = run(resume_text(), jd_text)
    assert out["matched_skills"] == REQUIRED
    assert out["missing_skills"] == []
    assert out["skill_score"] == 100


def test_partial_skill_match_is_proportional(jd_text):
    out = run(resume_text(skills="Python, Docker"), jd_text, required=["Python", "Docker", "Kafka", "Redis"])
    assert out["skill_score"] == 50
    assert set(out["missing_skills"]) == {"Kafka", "Redis"}


def test_skill_aliases_count(jd_text):
    out = run(resume_text(skills="Postgres, k8s, JS"), jd_text, required=["PostgreSQL", "Kubernetes", "JavaScript"])
    assert out["skill_score"] == 100


def test_no_required_skills_gives_zero_skill_score(jd_text):
    assert run(resume_text(), jd_text, required=[])["skill_score"] == 0


def test_structured_fields(jd_text):
    out = run(resume_text(), jd_text)
    assert out["candidate_name"] == "Asha Verma"
    assert out["contact"]["email"] == "asha.verma@example.com"
    assert out["highest_education"] == "bachelor"
    assert out["total_experience_years"] == pytest.approx(5.0, abs=0.2)
    assert out["experience_source"] == "dated roles"
    assert out["file_type"] == "pdf"


def test_docx_scores_like_pdf(jd_text):
    pdf, word = run(resume_text(), jd_text), run(resume_text(), jd_text, kind="docx")
    assert word["file_type"] == "docx"
    assert word["skill_score"] == pdf["skill_score"]
    assert word["highest_education"] == pdf["highest_education"]
    assert abs(word["text_score"] - pdf["text_score"]) <= 2


def test_strong_resume_outranks_weak_resume(jd_text):
    strong, weak = run(resume_text(), jd_text), run(WEAK, jd_text)
    assert strong["overall_score"] > weak["overall_score"] + 30
    assert strong["text_score"] > weak["text_score"]


def test_scores_stay_in_range(jd_text):
    for text in (resume_text(), WEAK, jd_text):
        out = run(text, jd_text)
        for key in ("skill_score", "lexical_score", "text_score", "overall_score"):
            assert 0 <= out[key] <= 100, key


def test_semantic_off_falls_back_to_keywords(jd_text):
    out = run(resume_text(), jd_text)
    assert out["semantic_used"] is False
    assert out["semantic_score"] is None
    assert out["text_score"] == out["lexical_score"]


def test_overall_uses_the_given_weights(jd_text):
    data = make_pdf(resume_text())
    only_skills = analyze(data, "r.pdf", jd_text, REQUIRED, {"skills": 1, "text": 0}, False, TODAY)
    only_text = analyze(data, "r.pdf", jd_text, REQUIRED, {"skills": 0, "text": 1}, False, TODAY)
    assert only_skills["overall_score"] == only_skills["skill_score"]
    assert only_text["overall_score"] == only_text["text_score"]


def test_warnings_for_a_thin_resume(jd_text):
    out = run("Python developer\nI write code and enjoy solving problems every day", jd_text)
    assert "No dated work experience was found." in out["warnings"]
    assert "No education was found." in out["warnings"]


def test_unreadable_file_raises(jd_text):
    with pytest.raises(UnreadableResume):
        analyze(b"%PDF-1.4 nonsense", "bad.pdf", jd_text, REQUIRED, WEIGHTS)


def test_extract_skills_and_match_required_helpers():
    assert extract_skills("We use Python and PostgreSQL on AWS") == ["AWS", "PostgreSQL", "Python"]
    matched, missing = match_required("python only", ["Python", "Go"])
    assert matched == ["Python"] and missing == ["Go"]


def test_text_similarity_orders_related_above_unrelated(jd_text):
    related = text_similarity(jd_text, resume_text())
    unrelated = text_similarity(jd_text, WEAK)
    assert related > unrelated
    assert text_similarity("", "") == 0.0


def test_a_skill_wrapped_over_two_lines_is_still_found():
    from analyzer import extract_skills, match_required

    text = "Reporting: Power BI, Tableau, Data\nVisualization, Agile"
    assert "Data Visualization" in extract_skills(text)
    assert match_required(text, ["Data Visualization"])[0] == ["Data Visualization"]
