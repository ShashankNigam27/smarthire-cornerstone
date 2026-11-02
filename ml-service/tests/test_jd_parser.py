from jd_parser import parse_job_description

from conftest import BACKEND_JD


def test_reads_skills_years_and_degree():
    out = parse_job_description(BACKEND_JD)
    assert {"Python", "FastAPI", "PostgreSQL", "Docker", "AWS"} <= set(out["skills"])
    assert out["min_experience_years"] == 3
    assert out["education_level"] == "bachelor"
    assert "Bachelor" in out["education_text"]


def test_preferred_skills_are_not_required():
    out = parse_job_description("Must have Python and Docker.\nNice to have: Kubernetes experience is a plus.")
    assert "Python" in out["skills"] and "Docker" in out["skills"]
    assert "Kubernetes" not in out["skills"]


def test_lowest_level_is_the_minimum():
    out = parse_job_description("A Bachelor's or Master's degree in Computer Science is required.")
    assert out["education_level"] == "bachelor"


def test_no_requirements_gives_empty_fields():
    out = parse_job_description("We are a friendly team that loves coffee and long walks on the beach.")
    assert out["skills"] == []
    assert out["min_experience_years"] is None
    assert out["education_level"] is None


def test_design_degrees_are_understood():
    assert parse_job_description("Requires a B.Des or equivalent degree.")["education_level"] == "bachelor"
    assert parse_job_description("Requires an M.Des degree.")["education_level"] == "master"


def test_a_skill_wrapped_over_two_lines_in_the_description_is_found():
    assert "Data Visualization" in parse_job_description("Requirements\n- Strong SQL, Python and Data\n  Visualization skills for dashboards and reports.")["skills"]
