"""Resume analysis: read the file -> spaCy skill matching -> TF-IDF cosine -> explainable score, plus structured fields."""

from __future__ import annotations

import re
from datetime import date

import spacy
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from spacy.matcher import PhraseMatcher
from spacy.tokens import Span
from spacy.util import filter_spans

from parsing import (
    EMAIL,
    LOW_OCR_CONFIDENCE,
    MIN_SPACE_RATIO,
    UnreadableResume,
    extract_certifications,
    extract_contact,
    extract_education_details,
    extract_education_lines,
    extract_experience_details,
    extract_experience_lines,
    read_document,
    stated_experience_years,
    total_experience_years,
)
import semantic
from redaction import find_institutions, redact_identity
from skills import GAZETTEER

__all__ = ["UnreadableResume", "analyze"]

# Blank English pipeline: tokenizer only. PhraseMatcher needs no trained model, so nothing to download.
nlp = spacy.blank("en")

_gaz_matcher = PhraseMatcher(nlp.vocab, attr="LOWER")
for canonical, aliases in GAZETTEER.items():
    _gaz_matcher.add(canonical, [nlp.make_doc(p) for p in [canonical, *aliases]])

# A raw TF-IDF cosine between a resume and a JD rarely exceeds ~0.4 even for a strong match,
# so it is rescaled: cosine >= TEXT_SIM_FULL counts as a 100 text-similarity score.
TEXT_SIM_FULL = 0.40

# Share of the text score that comes from the lexical (TF-IDF) side; the rest is semantic (SBERT). PRD: 0.4 / 0.6.
LEXICAL_SHARE = 0.4

SECTION_WORDS = {
    "resume", "curriculum", "vitae", "cv", "profile", "summary", "objective", "experience",
    "education", "skills", "contact", "projects", "certifications", "references",
}


# Lower-case words that sit inside real names ("Ludwig van Beethoven", "Ahmed bin Rashid").
NAME_PARTICLES = {"de", "da", "di", "du", "van", "von", "bin", "al", "la", "le"}


def guess_name(text: str) -> str | None:
    for line in [ln.strip() for ln in text.splitlines() if ln.strip()][:6]:
        words = line.replace(",", " ").split()
        if not 2 <= len(words) <= 4 or EMAIL.search(line) or any(ch.isdigit() for ch in line):
            continue
        if any(w.lower().strip(":") in SECTION_WORDS for w in words):
            continue
        # A name is written with capitals ("Asha Verma", "ASHA VERMA"); "Experienced engineer" is a phrase, not a person.
        if all(re.fullmatch(r"[A-Za-z][A-Za-z.'’-]*", w) and (w[0].isupper() or w.lower() in NAME_PARTICLES) for w in words):
            return " ".join(w.capitalize() if w.isupper() else w for w in words)
    # A one-word name ("Mansi") is accepted only as the very first line, and only when contact details
    # follow it, so a stray heading is not mistaken for a name.
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if len(lines) > 1 and re.fullmatch(r"[A-Z][a-z]{1,24}|[A-Z]{2,25}", lines[0]) and lines[0].lower() not in SECTION_WORDS:
        if EMAIL.search(lines[1]) or re.search(r"\+?\d[\d\s().-]{7,}", lines[1]):
            word = lines[0]
            return word.capitalize() if word.isupper() else word
    return None


def _flat(text: str) -> str:
    """Line breaks and runs of spaces become single spaces, so a skill that wraps across two lines ("Data" / "Visualization") still matches."""
    return re.sub(r"\s+", " ", text)


def extract_skills(text: str) -> list[str]:
    doc = nlp.make_doc(_flat(text))
    spans = [Span(doc, start, end, label=mid) for mid, start, end in _gaz_matcher(doc)]
    found = {nlp.vocab.strings[s.label] for s in filter_spans(spans)}  # keep the longest of overlapping matches
    return sorted(found, key=str.lower)


def match_required(text: str, required: list[str]) -> tuple[list[str], list[str]]:
    """Which required skills appear in the resume, honouring gazetteer aliases."""
    doc = nlp.make_doc(_flat(text))
    matcher = PhraseMatcher(nlp.vocab, attr="LOWER")
    alias_lookup = {c.lower(): [c, *a] for c, a in GAZETTEER.items()}
    for idx, skill in enumerate(required):
        phrases = {skill, *alias_lookup.get(skill.lower(), [])}
        for canonical, aliases in GAZETTEER.items():
            if skill.lower() in [a.lower() for a in aliases]:
                phrases.update([canonical, *aliases])
        matcher.add(f"req_{idx}", [nlp.make_doc(p) for p in phrases])
    hit = {int(nlp.vocab.strings[mid].split("_")[1]) for mid, _s, _e in matcher(doc)}
    matched = [s for i, s in enumerate(required) if i in hit]
    missing = [s for i, s in enumerate(required) if i not in hit]
    return matched, missing


def text_similarity(jd_text: str, resume_text: str) -> float:
    vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)
    try:
        matrix = vec.fit_transform([jd_text, resume_text])
    except ValueError:
        return 0.0
    return float(cosine_similarity(matrix[0], matrix[1])[0][0])


def build_summary(matched: list[str], missing: list[str], text_score: int) -> str:
    total = len(matched) + len(missing)
    if missing:
        shown = ", ".join(missing[:3]) + (f" and {len(missing) - 3} more" if len(missing) > 3 else "")
        skills_line = f"Matches {len(matched)} of {total} required skills; missing {shown}."
    else:
        skills_line = f"Matches all {total} required skills."
    if text_score >= 70:
        wording = "Resume wording closely tracks the job description."
    elif text_score >= 40:
        wording = "Resume wording partly overlaps the job description."
    else:
        wording = "Little wording overlap with the job description."
    return f"{skills_line} {wording}"


def analyze(
    data: bytes,
    filename: str,
    jd_text: str,
    required_skills: list[str],
    weights: dict,
    blind: bool = False,
    today: date | None = None,
) -> dict:
    doc = read_document(data, filename)
    original = doc.text
    name = guess_name(original)
    education_details, highest_education = extract_education_details(original)

    # Identity fields are always detected so they can be reported; they are removed from the
    # scoring text only in blind mode.
    institutions = find_institutions(original, [e["institution"] for e in education_details if e["institution"]])
    redacted, identity = redact_identity(original, name, institutions, doc.has_photo)
    if blind:
        text = redacted
    else:
        text = original
        identity["excluded"] = []
    matched, missing = match_required(text, required_skills)

    skill_score = round(100 * len(matched) / len(required_skills)) if required_skills else 0

    # Text match = 0.4 x lexical (TF-IDF) + 0.6 x semantic (SBERT), as in the PRD. Without the model it is lexical alone.
    lexical_score = min(100, round(100 * text_similarity(jd_text, text) / TEXT_SIM_FULL))
    semantic_cos = semantic.cosine(jd_text, text)
    semantic_score = semantic.to_score(semantic_cos) if semantic_cos is not None else None
    text_score = round(LEXICAL_SHARE * lexical_score + (1 - LEXICAL_SHARE) * semantic_score) if semantic_score is not None else lexical_score

    # This total covers only what this service reads (skills and text). The API combines it with experience and education.
    w_skills, w_text = float(weights.get("skills", 0.6)), float(weights.get("text", 0.4))
    total_w = (w_skills + w_text) or 1.0
    overall = round((w_skills * skill_score + w_text * text_score) / total_w)

    # Structured fields come from the original text (the redacted copy is only for scoring).
    contact = extract_contact(original)
    experience = extract_experience_details(original, today)
    years = total_experience_years(experience)
    years_source = "dated roles" if years is not None else None
    if years is None:
        years = stated_experience_years(original)
        years_source = "stated in resume" if years is not None else None
    certifications = extract_certifications(original)

    warnings: list[str] = []
    if doc.ocr_used and doc.ocr_confidence is not None and doc.ocr_confidence < LOW_OCR_CONFIDENCE:
        warnings.append(f"Scanned document read at {round(doc.ocr_confidence * 100)}% OCR confidence. Check the original resume.")
    if doc.ocr_used:
        letters = max(len(original.replace("\n", "")), 1)
        if original.count(" ") / letters < MIN_SPACE_RATIO:
            warnings.append("The scan was read without clear word spacing, so names and job titles may be wrong. Check the original resume.")
    if not experience:
        warnings.append("No dated work experience was found.")
    if not education_details:
        warnings.append("No education was found.")
    if not name:
        warnings.append("The candidate's name was not found.")
    if not contact["email"] and not contact["phone"]:
        warnings.append("No email or phone number was found.")

    return {
        "candidate_name": name,
        "file_type": doc.file_type,
        "ocr_used": doc.ocr_used,
        "parse_confidence": doc.ocr_confidence,
        "contact": contact,
        "skills": sorted({*extract_skills(text), *matched}, key=str.lower),
        "education": extract_education_lines(original),
        "education_details": education_details,
        "highest_education": highest_education,
        "experience": extract_experience_lines(original),
        "experience_details": [{k: v for k, v in e.items() if k != "_span"} for e in experience],
        "total_experience_years": years,
        "experience_source": years_source,
        "certifications": certifications,
        "warnings": warnings,
        "raw_text": text,
        "identity": identity,
        "institutions": institutions,
        "matched_skills": matched,
        "missing_skills": missing,
        "skill_score": skill_score,
        "lexical_score": lexical_score,
        "semantic_score": semantic_score,
        "semantic_used": semantic_score is not None,
        "text_score": text_score,
        "overall_score": overall,
        "summary": build_summary(matched, missing, text_score),
    }
