import json
import threading

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

import semantic
from analyzer import UnreadableResume, analyze
from jd_parser import parse_job_description

app = FastAPI(title="SmartHire ML service")


@app.on_event("startup")
def load_semantic_model() -> None:
    # Loaded in the background so the service answers straight away. A resume that arrives before it is ready is scored
    # with TF-IDF only, and the response says so.
    threading.Thread(target=semantic.warm_up, name="sbert-warmup", daemon=True).start()


@app.get("/health")
def health():
    return {"ok": True, "semantic": semantic.status(), "semantic_error": semantic.failure_reason()}


@app.post("/analyze")
def analyze_resume(
    file: UploadFile = File(...),
    jd_text: str = Form(...),
    required_skills: str = Form("[]"),
    weights: str = Form('{"skills": 0.6, "text": 0.4}'),
    blind: bool = Form(False),
):
    try:
        skills = [str(s).strip() for s in json.loads(required_skills) if str(s).strip()]
        weight_map = json.loads(weights)
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=400, detail="required_skills and weights must be JSON") from exc

    try:
        return analyze(file.file.read(), file.filename or "", jd_text, skills, weight_map, blind)
    except UnreadableResume as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


class JobDescription(BaseModel):
    jd_text: str


@app.post("/parse-jd")
def parse_jd(body: JobDescription):
    if len(body.jd_text.strip()) < 20:
        raise HTTPException(status_code=422, detail="The job description is too short to read requirements from.")
    return parse_job_description(body.jd_text)
