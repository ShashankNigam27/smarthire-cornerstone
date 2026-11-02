"""Pull structured requirements out of a pasted job description: skills, minimum experience, minimum education.

Rule-based, so the results are suggestions the recruiter reviews and edits, not facts.
"""

from __future__ import annotations

import re

import spacy
from spacy.matcher import PhraseMatcher
from spacy.tokens import Span
from spacy.util import filter_spans

from parsing import LEVEL_ORDER
from skills import GAZETTEER

nlp = spacy.blank("en")
_matcher = PhraseMatcher(nlp.vocab, attr="LOWER")
for canonical, aliases in GAZETTEER.items():
    _matcher.add(canonical, [nlp.make_doc(p) for p in [canonical, *aliases]])

# "4+ years", "at least 5 years", "3-5 years", "minimum of 2 yrs"
_YEARS = re.compile(r"(\d{1,2})\s*(?:\+|\s*(?:-|–|to)\s*\d{1,2})?\s*(?:years?|yrs?)\b", re.I)
_OPTIONAL = re.compile(r"\b(?:preferred|a plus|nice to have|bonus|desirable|advantage|optional)\b", re.I)
_BULLET = re.compile(r"^[\s\-•*·▪●○◦>]+")


def _sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+|\n+", text)
    return [_BULLET.sub("", p).strip() for p in parts if p.strip()]


def _required_part(text: str) -> str:
    """The description without anything marked optional: a 'Nice to have' heading and the bullets under it, or a sentence
    that says 'is a plus'. A skill that is only nice to have should not be something every candidate is marked down for."""
    kept: list[str] = []
    optional_block = False
    for line in text.splitlines():
        stripped = _BULLET.sub("", line).strip()
        if not stripped:
            continue
        is_bullet = stripped != line.strip()
        if not is_bullet and len(stripped) <= 60 and not stripped.endswith("."):  # a heading such as "Requirements" or "Nice to have:"
            optional_block = bool(_OPTIONAL.search(stripped))
            if optional_block:
                continue
        if optional_block:
            continue
        kept.extend(s for s in _sentences(stripped) if not _OPTIONAL.search(s))
    return "\n".join(kept)


def extract_skills(text: str) -> list[str]:
    """Skills from the gazetteer, in the order they first appear in the description."""
    doc = nlp.make_doc(re.sub(r"\s+", " ", _required_part(text)))  # a skill wrapped over two lines still matches
    spans = [Span(doc, start, end, label=match_id) for match_id, start, end in _matcher(doc)]
    first: dict[str, int] = {}
    for span in filter_spans(spans):  # overlapping matches (e.g. "Testing" inside "A/B Testing"): keep the longest
        first.setdefault(nlp.vocab.strings[span.label], span.start_char)
    return [name for name, _ in sorted(first.items(), key=lambda kv: kv[1])]


def extract_min_experience(text: str) -> int | None:
    """The first 'N years ... experience' requirement in the description."""
    for sentence in _sentences(text):
        for m in _YEARS.finditer(sentence):
            context = sentence[max(0, m.start() - 40): m.end() + 60]
            if re.search(r"\bexperience\b", context, re.I):
                years = int(m.group(1))
                if 0 < years <= 40:
                    return years
    return None


def extract_education(text: str) -> tuple[str | None, str | None]:
    """(minimum level, the sentence it came from). 'Bachelor's or Master's' means the lower one is enough."""
    levels: list[str] = []
    snippet: str | None = None
    optional_snippet: str | None = None
    for sentence in _sentences(text):
        lowest = None
        # a sentence can name several levels ("Bachelor's or Master's"): the lowest one is the minimum
        for level in LEVEL_ORDER:
            if _only_level(sentence, level):
                lowest = level
                break
        if lowest is None:
            continue
        if _OPTIONAL.search(sentence):
            optional_snippet = optional_snippet or sentence
            continue
        levels.append(lowest)
        snippet = snippet or sentence
    if not levels:
        return None, (optional_snippet[:140] if optional_snippet else None)
    level = min(levels, key=lambda lv: LEVEL_ORDER[lv])
    return level, (snippet[:140] if snippet else None)


def _only_level(sentence: str, level: str) -> str:
    """The sentence if it mentions this level, else an empty string (used to test levels one at a time)."""
    probes = {
        "diploma": re.compile(r"\b(?:diploma|associate(?:'?s)? degree)\b", re.I),
        "bachelor": re.compile(r"(?i:\bbachelor(?:'?s)?\b)|\b(?:B\.?Tech|B\.?Sc\.?|B\.?E\.?|B\.?S\.?|BBA|BCA|B\.?Com|B\.?Des\.?|B\.?Arch\.?|B\.?Pharm\.?|BFA|LLB)(?![A-Za-z])"),
        "master": re.compile(r"(?i:\bmaster(?:'?s)?\b)|\b(?:M\.?Tech|M\.?Sc\.?|M\.?S\.?|MBA|MCA|M\.?Des\.?|M\.?Arch\.?|M\.?Pharm\.?|MFA|LLM)(?![A-Za-z])"),
        "phd": re.compile(r"\b(?:ph\.?\s?d|doctorate)\b", re.I),
    }
    return sentence if probes[level].search(sentence) else ""


def parse_job_description(text: str) -> dict:
    level, snippet = extract_education(text)
    return {
        "skills": extract_skills(text),
        "min_experience_years": extract_min_experience(text),
        "education_level": level,
        "education_text": snippet,
    }
