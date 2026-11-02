"""The HTTP surface the Node API calls: /health, /analyze and /parse-jd."""

import json

import pytest
from fastapi.testclient import TestClient

from main import app

from conftest import BACKEND_JD, make_docx, make_pdf, resume_text


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def analyze_call(client, data, name="resume.pdf", **fields):
    form = {"jd_text": BACKEND_JD, "required_skills": json.dumps(["Python", "Docker"]), "weights": json.dumps({"skills": 0.6, "text": 0.4}), "blind": "false", **fields}
    return client.post("/analyze", files={"file": (name, data)}, data=form)


def test_health(client):
    body = client.get("/health").json()
    assert body["ok"] is True
    assert body["semantic"] == "unavailable"  # the suite switches the semantic model off (conftest)


def test_analyze_pdf(client):
    res = analyze_call(client, make_pdf(resume_text()))
    assert res.status_code == 200
    body = res.json()
    assert body["candidate_name"] == "Asha Verma"
    assert body["skill_score"] == 100
    assert 0 <= body["overall_score"] <= 100


def test_analyze_docx(client):
    res = analyze_call(client, make_docx(resume_text()), name="resume.docx")
    assert res.status_code == 200 and res.json()["file_type"] == "docx"


def test_analyze_blind_flag(client):
    body = analyze_call(client, make_pdf(resume_text()), blind="true").json()
    assert "email" in body["identity"]["excluded"]
    assert "asha.verma@example.com" not in body["raw_text"]


def test_unreadable_file_is_422(client):
    res = analyze_call(client, b"not a resume")
    assert res.status_code == 422
    assert res.json()["detail"]


def test_bad_json_fields_are_400(client):
    res = analyze_call(client, make_pdf(resume_text()), required_skills="not json")
    assert res.status_code == 400


def test_missing_file_is_validation_error(client):
    res = client.post("/analyze", data={"jd_text": BACKEND_JD})
    assert res.status_code == 422


def test_parse_jd(client):
    res = client.post("/parse-jd", json={"jd_text": BACKEND_JD})
    assert res.status_code == 200
    assert res.json()["min_experience_years"] == 3


def test_parse_jd_too_short_is_422(client):
    assert client.post("/parse-jd", json={"jd_text": "hi"}).status_code == 422
