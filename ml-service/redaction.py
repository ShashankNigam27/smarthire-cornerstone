"""Blind-screening redaction: removes identity and bias-prone details from the text the scorer sees.

Covers name, email, phone, gender-coded terms, age indicators and college/university names (the PRD's list), and reports an
embedded photo. The original resume is never changed. A field counts as excluded only if it is verifiably gone afterwards.

Not covered, and said so in the UI: other people's names, employers, graduation years (they are needed for experience),
nationality, marital status, religion, and anything the patterns below miss.
"""

from __future__ import annotations

import re

from parsing import EMAIL, TITLE_WORDS, phones

INSTITUTION_MASK = "accredited institution"

# ---------------------------------------------------------------- name

def _name_pattern(name: str) -> re.Pattern:
    tokens = sorted({name, *[t for t in name.split() if len(t) >= 2]}, key=len, reverse=True)
    return re.compile(r"(?<!\w)(?:" + "|".join(re.escape(t) for t in tokens) + r")(?!\w)", re.I)


def _name_tokens_present(name: str, text: str) -> bool:
    """Independent check used to verify redaction: is any name token still in the text as a whole word?"""
    return any(re.search(r"(?<!\w)" + re.escape(t) + r"(?!\w)", text, re.I) for t in name.split() if len(t) >= 2)


# ---------------------------------------------------------------- gender-coded terms

_PRONOUNS = {"he": "they", "she": "they", "him": "them", "her": "their", "his": "their", "hers": "theirs", "himself": "themselves", "herself": "themselves"}
# Only lower-case and Capitalised forms, so acronyms such as HE or SHE are left alone.
_PRONOUN_FORMS = sorted({f for w in _PRONOUNS for f in (w, w.capitalize())}, key=len, reverse=True)
_PRONOUN_RE = re.compile(r"(?<![\w'’])(?:" + "|".join(_PRONOUN_FORMS) + r")(?![\w'’])")

_COMPOUNDS = {
    "chairman": "chairperson", "chairwoman": "chairperson", "salesman": "salesperson", "saleswoman": "salesperson",
    "businessman": "businessperson", "businesswoman": "businessperson", "spokesman": "spokesperson", "spokeswoman": "spokesperson",
    "foreman": "foreperson", "craftsman": "craftsperson", "fireman": "firefighter", "policeman": "police officer", "policewoman": "police officer",
    "workman": "worker", "repairman": "repairer",
}
_COMPOUND_RE = re.compile(r"\b(?:" + "|".join(_COMPOUNDS) + r")\b", re.I)

_GENDER_WORDS = (
    "male", "males", "female", "females", "man", "men", "woman", "women", "gentleman", "gentlemen", "lady", "ladies", "boy", "boys", "girl", "girls",
    "husband", "wife", "father", "mother", "son", "sons", "daughter", "daughters", "sir", "madam",
)
_GENDER_WORD_RE = re.compile(r"(?<![\w'’-])(?:" + "|".join(_GENDER_WORDS) + r")(?![\w'’])", re.I)
# Capitalised on purpose: "MS" is a degree and "miss" is a verb.
_TITLE_RE = re.compile(r"\b(?:Mr|Mrs|Ms|Mx)\b\.?|\bMiss(?=[ \t]+[A-Z])")
_GENDER_LINE_RE = re.compile(r"(?im)^[ \t]*(?:gender|sex|pronouns?)[ \t]*[:\-–][^\n]*$")

# ---------------------------------------------------------------- age indicators

_DOB_RE = re.compile(r"\b(?:date[ \t]+of[ \t]+birth|d\.?o\.?b\.?|birth[ \t]?date|birthday)\b[ \t]*[:\-–]?[ \t]*[^|\n;]{0,30}", re.I)
_BORN_RE = re.compile(r"\bborn[ \t]+(?:on[ \t]+|in[ \t]+)?[^\n|;.]{0,25}?\b(?:19|20)\d{2}\b", re.I)
_AGE_LABEL_RE = re.compile(r"\bage[d]?[ \t]*[:\-–]?[ \t]*\d{2}\b(?:[ \t]*(?:years?|yrs?))?", re.I)
_YEARS_OLD_RE = re.compile(r"\b\d{2}[ \t-]*(?:years?|yrs?)[ \t-]*old\b", re.I)
_AGE_RES = (_DOB_RE, _BORN_RE, _AGE_LABEL_RE, _YEARS_OLD_RE)

# ---------------------------------------------------------------- institutions

_CAP = r"[A-Z][\w&'’.-]*"
_CAPS = r"[A-Z][A-Z&'’.-]+"
_SP = r"[ \t]+"
_INSTITUTION_RES = (
    re.compile(rf"(?:The{_SP})?University{_SP}of{_SP}{_CAP}(?:{_SP}(?:at{_SP})?{_CAP}){{0,2}}"),  # University of Colorado Boulder
    re.compile(rf"(?:{_CAP}{_SP}){{1,2}}(?:University|College)\b"),  # Boston University, Imperial College
    re.compile(rf"(?:{_CAP}{_SP}){{0,2}}Institute{_SP}of{_SP}{_CAP}(?:{_SP}{_CAP})?"),  # Indian Institute of Technology Bombay
    re.compile(rf"(?:{_CAP}{_SP}){{1,2}}(?:Business|Law|Medical|Dental|Graduate){_SP}School\b"),
    re.compile(rf"\bUNIVERSITY{_SP}OF{_SP}{_CAPS}(?:{_SP}{_CAPS}){{0,2}}"),  # all-caps headings
    re.compile(rf"(?:{_CAPS}{_SP}){{1,2}}(?:UNIVERSITY|COLLEGE)\b"),
    re.compile(r"\b(?:IIT|NIT|IIIT|BITS|IIM)\b(?:[ \t-]+[A-Z][a-z]+)?"),
    re.compile(r"\b(?:MIT|UCLA|UCSD|NYU|CMU|NUS|NTU)\b"),
)
_NOT_PART_OF_NAME = re.compile(r"(?:the|at|in|of|and|for|with|from|to)", re.I)


def _trim_institution(name: str) -> str:
    """Drop leading words that are job titles or small words ('Analyst Boston University' -> 'Boston University')."""
    words = name.split()
    while len(words) > 1 and (TITLE_WORDS.fullmatch(words[0]) or _NOT_PART_OF_NAME.fullmatch(words[0])) and not words[0].lower().startswith("university"):
        words.pop(0)
    return " ".join(words)


def find_institutions(text: str, known: tuple[str, ...] | list[str] = ()) -> list[str]:
    """School names in the text, longest first. `known` are names the parser already pulled out of education lines."""
    found: dict[str, str] = {}
    for pattern in _INSTITUTION_RES:
        for m in pattern.finditer(text):
            name = _trim_institution(re.sub(r"\s+", " ", m.group()).strip(" ,.-"))
            if len(name) >= 3:
                found.setdefault(name.lower(), name)
    for name in known:
        name = re.sub(r"\s+", " ", name or "").strip(" ,.-")
        if len(name) >= 3:
            found.setdefault(name.lower(), name)
    return sorted(found.values(), key=len, reverse=True)


def mask_institutions(text: str, institutions: list[str] | tuple[str, ...]) -> tuple[str, int]:
    count = 0
    for inst in institutions:
        text, n = re.subn(r"(?<!\w)" + re.escape(inst).replace(r"\ ", r"\s+") + r"(?!\w)", INSTITUTION_MASK, text, flags=re.I)
        count += n
    return text, count


# ---------------------------------------------------------------- the whole pass

def _swap_pronoun(m: re.Match) -> str:
    word = m.group()
    new = _PRONOUNS[word.lower()]
    return new.capitalize() if word[0].isupper() else new


def _swap_compound(m: re.Match) -> str:
    word = m.group()
    new = _COMPOUNDS[word.lower()]
    return new.capitalize() if word[0].isupper() else new


def redact_gender(text: str) -> tuple[str, int]:
    count = 0
    for pattern, repl in (
        (_GENDER_LINE_RE, ""),
        (_COMPOUND_RE, _swap_compound),
        (_PRONOUN_RE, _swap_pronoun),
        (_TITLE_RE, ""),
        (_GENDER_WORD_RE, ""),
    ):
        text, n = pattern.subn(repl, text)
        count += n
    return text, count


def redact_age(text: str) -> tuple[str, int]:
    count = 0
    for pattern in _AGE_RES:
        text, n = pattern.subn("", text)
        count += n
    return text, count


def _gender_left(text: str) -> bool:
    return any(p.search(text) for p in (_GENDER_LINE_RE, _COMPOUND_RE, _PRONOUN_RE, _TITLE_RE, _GENDER_WORD_RE))


def _age_left(text: str) -> bool:
    return any(p.search(text) for p in _AGE_RES)


def redact_identity(
    text: str,
    name: str | None,
    institutions: list[str] | tuple[str, ...] = (),
    has_photo: bool = False,
) -> tuple[str, dict]:
    """Remove identity fields from the text used for scoring and report what was found and what is verifiably gone."""
    detected: list[str] = []
    redacted = text

    if EMAIL.search(text):
        detected.append("email")
        redacted = EMAIL.sub("[email]", redacted)
    for phone in phones(text):
        if "phone" not in detected:
            detected.append("phone")
        redacted = redacted.replace(phone, "[phone]")
    if name:
        detected.append("name")
        redacted = _name_pattern(name).sub("[name]", redacted)
    if has_photo:
        detected.append("photo")  # the scorer only ever receives text, so a photo cannot reach it

    redacted, gender_hits = redact_gender(redacted)
    if gender_hits:
        detected.append("gender")
    redacted, age_hits = redact_age(redacted)
    if age_hits:
        detected.append("age")
    redacted, school_hits = mask_institutions(redacted, institutions)
    if school_hits:
        detected.append("institution")
    redacted = re.sub(r"[ \t]{2,}", " ", redacted)

    still_there = {
        "email": bool(EMAIL.search(redacted)),
        "phone": bool(phones(redacted)),
        "name": bool(name and _name_tokens_present(name, redacted)),
        "photo": False,
        "gender": _gender_left(redacted),
        "age": _age_left(redacted),
        "institution": any(re.search(r"(?<!\w)" + re.escape(i) + r"(?!\w)", redacted, re.I) for i in institutions),
    }
    excluded = [f for f in detected if not still_there[f]]
    return redacted, {"detected": detected, "excluded": excluded}
