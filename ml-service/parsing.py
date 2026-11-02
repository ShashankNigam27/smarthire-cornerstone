"""Reading resumes (PDF, Word, scanned PDF) and pulling structured fields out of the text.

Everything here is rule-based and deterministic. It works well on conventionally laid-out resumes and
will miss unusual layouts, which is why the analyzer also returns warnings for the recruiter to check.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass
from datetime import date

import pymupdf

from skills import GAZETTEER

# ---------------------------------------------------------------- shared patterns

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE = re.compile(r"\+?\d[\d\s().-]{7,}\d")
LINKS = re.compile(r"(?:https?://)?(?:www\.)?(?:linkedin\.com|github\.com)/[^\s,;|)]+", re.I)
YEAR = re.compile(r"\b(?:19|20)\d{2}\b")


def phones(text: str) -> list[str]:
    """Phone-like strings of 9-15 digits. Year ranges such as 2019 - 2022 only have 8 digits, so they never match."""
    return [m.group() for m in PHONE.finditer(text) if 9 <= sum(c.isdigit() for c in m.group()) <= 15]


class UnreadableResume(Exception):
    pass


# ---------------------------------------------------------------- reading files

MIN_TEXT_CHARS = 40
MAX_OCR_PAGES = 6
OCR_DPI = 300
MIN_SPACE_RATIO = 0.10  # normal English text is about 0.15; far lower means the OCR dropped word spaces
LOW_OCR_CONFIDENCE = 0.85

_ocr_engine = None


def _get_ocr():
    global _ocr_engine
    if _ocr_engine is None:
        from rapidocr_onnxruntime import RapidOCR  # imported lazily: it takes a moment to load and is rarely needed

        _ocr_engine = RapidOCR()
    return _ocr_engine


@dataclass
class Document:
    text: str
    file_type: str  # "pdf" or "docx"
    ocr_used: bool = False
    ocr_confidence: float | None = None  # mean recognition confidence, 0-1, only when OCR ran
    has_photo: bool = False  # a picture the size of a headshot is embedded (not detectable in scans, where the whole page is a picture)


def _rows_from_ocr(items: list[tuple[float, float, float, str]]) -> list[str]:
    """Group OCR text boxes (top, bottom, left, text) into lines of text, top to bottom, left to right."""
    rows: list[list[tuple[float, float, float, str]]] = []
    for it in sorted(items, key=lambda t: (t[0] + t[1]) / 2):
        cy = (it[0] + it[1]) / 2
        height = max(it[1] - it[0], 1.0)
        if rows:
            last = rows[-1]
            last_cy = sum((t[0] + t[1]) / 2 for t in last) / len(last)
            if abs(cy - last_cy) <= 0.6 * height:
                last.append(it)
                continue
        rows.append([it])
    return [fix_ocr_spacing("  ".join(t[3] for t in sorted(row, key=lambda t: t[2]))) for row in rows]


# Words that legitimately contain a lower-case letter followed by a capital, so they must not be split.
_PROTECTED = {w.lower().replace(" ", "") for name, aliases in GAZETTEER.items() for w in (name, *aliases)}
_PROTECTED |= {"phd", "linkedin", "youtube", "iphone", "ios", "macos", "openai", "devops", "powerpoint", "wordpress", "sharepoint", "photoshop", "mcdonald"}
_CAMEL = re.compile(r"(?<=[a-z])(?=[A-Z])")


def fix_ocr_spacing(line: str) -> str:
    """Repair the most common OCR spacing mistakes. Used on OCR output only, never on normal PDF text.

    The OCR model often runs words together ("JamesWhitfield", "NorthwindLabs,2019") and reads a "|" as "I".
    """
    line = re.sub(r"\s[Il]\s(?=[\w.+-]+@|\+?\d|\(?\d{3})", " | ", line)  # "WA I j.doe@x.com" -> "WA | j.doe@x.com"
    line = re.sub(r"(?<=[,;])(?=[A-Za-z])", " ", line)  # "Seattle,WA" -> "Seattle, WA"
    out = []
    for token in line.split(" "):
        bare = token.strip(".,;:()[]").lower()
        if "@" in token or "://" in token or bare.startswith(("www.", "http")) or bare in _PROTECTED:
            out.append(token)
        else:
            out.append(_CAMEL.sub(" ", token))
    return " ".join(out)


def _ocr_pdf(doc: pymupdf.Document) -> tuple[str, float]:
    import numpy as np

    engine = _get_ocr()
    lines: list[str] = []
    weighted = 0.0
    chars = 0
    for page in list(doc)[:MAX_OCR_PAGES]:
        pix = page.get_pixmap(dpi=OCR_DPI, alpha=False)
        image = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
        result, _ = engine(image)
        items = []
        for box, text, score in result or []:
            ys = [p[1] for p in box]
            xs = [p[0] for p in box]
            items.append((min(ys), max(ys), min(xs), text))
            weighted += float(score) * len(text)
            chars += len(text)
        lines.extend(_rows_from_ocr(items))
        lines.append("")
    return "\n".join(lines), (weighted / chars if chars else 0.0)


def _pdf_has_photo(doc: pymupdf.Document) -> bool:
    """A headshot is a smallish picture on the first pages: big enough to be a face, far smaller than a full-page scan."""
    try:
        for page in list(doc)[:2]:
            page_area = max(page.rect.width * page.rect.height, 1.0)
            for img in page.get_images(full=True):
                if img[2] < 60 or img[3] < 60:  # width, height in pixels: icons and rules are not photos
                    continue
                for rect in page.get_image_rects(img[0]):
                    if 0.003 <= (rect.width * rect.height) / page_area <= 0.35:
                        return True
    except Exception:
        return False
    return False


def _read_pdf(data: bytes) -> Document:
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise UnreadableResume("The file could not be opened as a PDF.") from exc
    with doc:
        text = "\n".join(page.get_text() for page in doc)
        if len(text.strip()) >= MIN_TEXT_CHARS:
            return Document(text, "pdf", has_photo=_pdf_has_photo(doc))
        # Image-only PDF (a scan or a photo): read it with OCR instead of failing.
        try:
            ocr_text, confidence = _ocr_pdf(doc)
        except Exception as exc:  # a broken OCR engine must not take the whole service down
            raise UnreadableResume("No text found, and reading the scan failed.") from exc
    if len(ocr_text.strip()) < MIN_TEXT_CHARS:
        raise UnreadableResume("No readable text found, even after OCR.")
    return Document(ocr_text, "pdf", ocr_used=True, ocr_confidence=round(confidence, 3))


def _read_docx(data: bytes) -> Document:
    from docx import Document as WordDocument
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    try:
        word = WordDocument(io.BytesIO(data))
    except Exception as exc:
        raise UnreadableResume("The file could not be opened as a Word document.") from exc

    lines: list[str] = []
    for section in word.sections:  # name and contact details are often placed in the page header
        lines.extend(p.text for p in section.header.paragraphs if p.text.strip())
    for child in word.element.body.iterchildren():
        if child.tag.endswith("}p"):
            lines.append(Paragraph(child, word).text)
        elif child.tag.endswith("}tbl"):
            for row in Table(child, word).rows:
                cells: list[str] = []
                for cell in row.cells:
                    t = cell.text.strip().replace("\n", " ")
                    if t and (not cells or cells[-1] != t):  # merged cells repeat their text
                        cells.append(t)
                if cells:
                    lines.append(" | ".join(cells))
    text = "\n".join(lines)
    if len(text.strip()) < MIN_TEXT_CHARS:
        raise UnreadableResume("No readable text found in the Word document.")
    try:
        has_photo = any(part.content_type.startswith("image/") for part in word.part.package.iter_parts())
    except Exception:
        has_photo = False
    return Document(text, "docx", has_photo=has_photo)


def read_document(data: bytes, filename: str = "") -> Document:
    """Open a resume. The file's real type is decided by its first bytes, not its name."""
    name = filename.lower()
    if data[:4] == b"%PDF":
        return _read_pdf(data)
    if data[:2] == b"PK":  # a zip container, which is what .docx is
        return _read_docx(data)
    if name.endswith(".doc"):
        raise UnreadableResume("Old .doc files are not supported. Save the resume as .docx or PDF.")
    if name.endswith(".pdf"):
        raise UnreadableResume("The file could not be opened as a PDF.")
    raise UnreadableResume("Unsupported file type. Use PDF or Word (.docx).")


# ---------------------------------------------------------------- sections

_HEADINGS = {
    "experience": {"experience", "work experience", "professional experience", "employment", "employment history", "work history", "career history", "internships", "internship experience"},
    "education": {"education", "academic background", "academics", "qualifications", "education and training"},
    "skills": {"skills", "technical skills", "core competencies", "key skills", "skills and tools"},
    "projects": {"projects", "personal projects", "academic projects", "key projects"},
    "certifications": {"certifications", "certificates", "licenses", "licences", "licenses and certifications", "certifications and licenses", "courses and certifications", "certifications and courses"},
    "summary": {"summary", "profile", "objective", "about", "about me", "professional summary", "career objective"},
    "other": {"awards", "achievements", "languages", "interests", "references", "publications", "hobbies", "volunteering", "extracurricular activities"},
}
_HEADING_LOOKUP = {phrase: section for section, phrases in _HEADINGS.items() for phrase in phrases}


def _heading_of(line: str) -> str | None:
    s = line.strip().strip(":-–—_ ").lower().replace("&", "and")
    s = re.sub(r"\s+", " ", s)
    if not s or len(s) > 40:
        return None
    return _HEADING_LOOKUP.get(s)


def split_sections(text: str) -> dict[str, list[str]]:
    """Lines grouped under the resume's headings. Lines before the first heading are under 'header'."""
    sections: dict[str, list[str]] = {"header": []}
    current = "header"
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        heading = _heading_of(line)
        if heading:
            current = heading
            sections.setdefault(current, [])
            continue
        sections.setdefault(current, []).append(line)
    return sections


# ---------------------------------------------------------------- contact

def extract_contact(text: str) -> dict:
    email = EMAIL.search(text)
    phone = phones(text)
    links = []
    for m in LINKS.finditer(text):
        url = m.group().rstrip(".")
        if url.lower() not in (x.lower() for x in links):
            links.append(url)
    return {"email": email.group() if email else None, "phone": phone[0].strip() if phone else None, "links": links[:3]}


# ---------------------------------------------------------------- education

LEVEL_ORDER = {"diploma": 1, "bachelor": 2, "master": 3, "phd": 4}

_PHD = re.compile(r"\b(?:ph\.?\s?d|doctorate|doctor of philosophy)\b", re.I)
_MASTER_WORD = re.compile(r"\bmaster(?:'?s)?\b", re.I)
_MASTER_SHORT = re.compile(r"\b(?:M\.?S\.?|M\.?A\.?|M\.?E\.?|M\.?Tech|M\.?Sc\.?|M\.?Eng\.?|MBA|MCA|M\.?Des\.?|M\.?Arch\.?|M\.?Pharm\.?|MFA|LLM)(?![A-Za-z])")
_BACHELOR_WORD = re.compile(r"\bbachelor(?:'?s)?\b", re.I)
_BACHELOR_SHORT = re.compile(r"\b(?:B\.?S\.?|B\.?A\.?|B\.?E\.?|B\.?Tech|B\.?Sc\.?|BBA|B\.?Com|BCA|B\.?Des\.?|B\.?Arch\.?|B\.?Pharm\.?|BFA|LLB)(?![A-Za-z])")
_DIPLOMA = re.compile(r"\b(?:diploma|associate(?:'?s)? degree)\b", re.I)

INSTITUTION = re.compile(r"\b(?:university|college|institute|school|academy|IIT|NIT|IIIT|BITS|IIM)\b", re.I)

_DEGREE_PHRASE = re.compile(
    r"(?:Bachelor|Master|Doctor)(?:'?s)?(?:\s+of\s+(?:Science|Arts|Engineering|Technology|Business Administration|Commerce|Philosophy|Fine Arts|Computer Applications))?"
    r"|Ph\.?\s?D|MBA|MCA|BBA|BCA|B\.?Des\.?|M\.?Des\.?|B\.?Arch\.?|M\.?Arch\.?|B\.?Pharm\.?|M\.?Pharm\.?|BFA|MFA|LLB|LLM|B\.?Com|B\.?Tech|M\.?Tech|B\.?Sc\.?|M\.?Sc\.?|B\.?Eng\.?|M\.?Eng\.?|B\.?S\.?|M\.?S\.?|B\.?A\.?|M\.?A\.?|B\.?E\.?|M\.?E\.?|Diploma|Associate(?:'?s)? degree",
    re.I,
)


def detect_level(text: str) -> str | None:
    """Highest degree level mentioned in the text ('diploma' < 'bachelor' < 'master' < 'phd'), or None."""
    if _PHD.search(text):
        return "phd"
    if _MASTER_WORD.search(text) or _MASTER_SHORT.search(text):
        return "master"
    if _BACHELOR_WORD.search(text) or _BACHELOR_SHORT.search(text):
        return "bachelor"
    if _DIPLOMA.search(text):
        return "diploma"
    return None


def _join_wrapped(lines: list[str]) -> list[str]:
    """A long line that wraps in the document ends with a comma and continues on the next, shorter line
    ("B.Tech CSE, Madhav Institute of Technology and Science," / "Gwalior, 2022"). Put such lines back together."""
    out: list[str] = []
    i = 0
    while i < len(lines):
        line = lines[i]
        # Also a degree line with no year whose next, short line has one ("... Aligarh Muslim" / "University, 2021"): the wrap fell mid-name.
        while (
            i + 1 < len(lines)
            and 0 < len(lines[i + 1]) <= 60
            and not _heading_of(lines[i + 1])
            and (line.endswith(",") or (detect_level(line) is not None and not YEAR.search(line) and YEAR.search(lines[i + 1])))
        ):
            i += 1
            line = f"{line} {lines[i]}"
        out.append(line)
        i += 1
    return out


def extract_education_lines(text: str) -> list[str]:
    out: list[str] = []
    for line in _join_wrapped([ln.strip() for ln in text.splitlines()]):
        if not line or len(line) > 140:
            continue
        has_degree = detect_level(line) is not None and (
            _PHD.search(line) or _MASTER_WORD.search(line) or _BACHELOR_WORD.search(line) or _DIPLOMA.search(line) or INSTITUTION.search(line)
        )
        # A real degree line names a school or a year, or is short. A long sentence that merely
        # mentions "PhD" (for example in a summary) is not an education entry.
        looks_like_entry = INSTITUTION.search(line) or YEAR.search(line) or len(line) <= 60
        if has_degree and looks_like_entry and line not in out:
            out.append(line)
    return out[:5]


def _clean(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip(" ,;:|-–—()[]")


def parse_education_line(line: str) -> dict:
    segments = [_clean(s) for s in re.split(r"\s*[,|]\s*|\s+[–—-]\s+", line)]
    segments = [s for s in segments if s]
    year = None
    m = list(re.finditer(r"\b(?:19|20)\d{2}\b", line))
    if m:
        year = int(m[-1].group())

    institution = None
    for s in segments:
        if INSTITUTION.search(s):
            institution = _clean(re.sub(r"\(?\b(?:19|20)\d{2}\b(?:\s*[-–—]\s*(?:(?:19|20)\d{2}|present))?\)?", "", s))
            break

    degree = None
    field = None
    for i, s in enumerate(segments):
        pm = _DEGREE_PHRASE.search(s)
        if pm and detect_level(s):
            degree = _clean(pm.group())
            rest = _clean(re.sub(r"^(?:in|of|-|:)\s+", "", (s[: pm.start()] + " " + s[pm.end():]).strip(), flags=re.I))
            rest = re.sub(r"^(?:in|of)\s+", "", rest, flags=re.I)
            if rest and not INSTITUTION.search(rest) and not YEAR.fullmatch(rest):
                field = rest
            else:
                for other in segments[i + 1:]:
                    if not INSTITUTION.search(other) and not re.fullmatch(r"(?:19|20)\d{2}", other) and not YEAR.search(other):
                        field = other
                        break
            break
    return {"text": line, "degree": degree, "level": detect_level(line), "field": field, "institution": institution or None, "year": year}


def extract_education_details(text: str) -> tuple[list[dict], str | None]:
    entries = [parse_education_line(ln) for ln in extract_education_lines(text)]
    levels = [e["level"] for e in entries if e["level"]]
    highest = max(levels, key=lambda lv: LEVEL_ORDER[lv]) if levels else None
    return entries, highest


# ---------------------------------------------------------------- experience

_MONTHS = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}
_DATE = r"(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?,?\s+)?(?:19|20)\d{2}|\d{1,2}/(?:19|20)\d{2}"
_RANGE = re.compile(rf"({_DATE})\s*(?:-|–|—|to|until|till)\s*({_DATE}|present|current|now|ongoing|till date)", re.I)

_TILL_DATE = re.compile(r"(?:[-–—]|\bto\b|\buntil\b|\btill\b)?\s*(?:till|to|until)\s+date\b", re.I)
_TITLE_WORDS = re.compile(
    r"\b(?:engineer|developer|analyst|manager|intern|internship|lead|scientist|consultant|officer|director|associate|specialist|designer|architect|"
    r"administrator|executive|coordinator|assistant|head|founder|trainee|programmer|technician|researcher|professor|teacher|advisor|representative|owner|president|vp|"
    r"lecturer|instructor|tutor|fellow)\b",
    re.I,
)
TITLE_WORDS = _TITLE_WORDS
_DEGREE_WORDS = re.compile(r"\b(?:bachelor|master|ph\.?\s?d|diploma|b\.?tech|m\.?tech|b\.?sc|m\.?sc|b\.?des|m\.?des|b\.?arch|m\.?arch|b\.?pharm|m\.?pharm|bfa|mfa|llb|llm)\b", re.I)


def _is_education_line(line: str) -> bool:
    """A degree, or a school with no job title, is education. 'Research Analyst, Boston University' is a job."""
    return bool(_DEGREE_WORDS.search(line) or (INSTITUTION.search(line) and not _TITLE_WORDS.search(line)))


def _parse_date(token: str) -> tuple[int, int | None]:
    token = token.strip().lower()
    m = re.fullmatch(r"(\d{1,2})/((?:19|20)\d{2})", token)
    if m:
        return int(m.group(2)), int(m.group(1))
    year = int(YEAR.search(token).group())  # type: ignore[union-attr]
    mon = re.match(r"([a-z]{3})", token)
    return year, _MONTHS.get(mon.group(1)) if mon else None


def _idx(year: int, month: int | None) -> int:
    # A year with no month is treated as mid-year, so a 2019-2022 range is 36 months rather than 48.
    return year * 12 + ((month or 7) - 1)


def _fmt(year: int, month: int | None) -> str:
    return f"{year}-{month:02d}" if month else str(year)


def _split_header(header: str) -> tuple[str | None, str | None]:
    parts = [_clean(p) for p in re.split(r"\s+(?:at|@)\s+|\s*[|•·]\s*|\s+[–—-]\s+|\s*,\s*", header)]
    parts = [p for p in parts if p]
    if not parts:
        return None, None
    if len(parts) == 1:
        return parts[0], None
    a, b = parts[0], parts[1]
    if _TITLE_WORDS.search(b) and not _TITLE_WORDS.search(a):
        return b, a
    return a, b


def extract_experience_details(text: str, today: date | None = None) -> list[dict]:
    today = today or date.today()
    now_idx = _idx(today.year, today.month)
    sections = split_sections(text)
    lines = sections.get("experience") or [ln.strip() for ln in text.splitlines() if ln.strip()]

    entries: list[dict] = []
    seen: set[tuple] = set()
    for i, line in enumerate(lines):
        line = _TILL_DATE.sub(" - Present", line)
        m = _RANGE.search(line)
        if not m or _is_education_line(line) or len(line) > 160:
            continue
        header = _clean(re.sub(r"[()\[\]]", " ", line[: m.start()] + " " + line[m.end():]))
        if len(header) < 3 and i > 0 and not _RANGE.search(lines[i - 1]):
            header = _clean(lines[i - 1])  # the date sits on its own line under the title
        title, company = _split_header(header)
        if not title or title.isdigit() or _heading_of(title) or len(title) > 90:
            continue

        sy, sm = _parse_date(m.group(1))
        end_token = m.group(2).lower()
        if end_token in ("present", "current", "now", "ongoing", "till date"):
            ey, em, present = today.year, today.month, True
        else:
            ey, em = _parse_date(end_token)
            present = False
        # "Jan 2020 - Dec 2024" runs to the end of December, so a stated end month (or the current month) counts in full.
        end_idx = _idx(ey, em) + (1 if em else 0)
        start_idx, end_idx = _idx(sy, sm), min(end_idx, now_idx + 1)
        if sm is None and em is None and not present and end_idx == start_idx:
            end_idx = start_idx + 6  # both ends are bare years and equal: assume about half a year
        elif present and sm is None:
            end_idx = now_idx
        if start_idx > now_idx or end_idx <= start_idx:
            continue

        key = (title.lower(), (company or "").lower(), sy, sm)
        if key in seen:
            continue
        seen.add(key)
        entries.append(
            {
                "title": title,
                "company": company,
                "start": _fmt(sy, sm),
                "end": "Present" if present else _fmt(ey, em),
                "durationMonths": end_idx - start_idx,
                "_span": (start_idx, end_idx),
            }
        )
    return entries[:12]


def total_experience_years(entries: list[dict]) -> float | None:
    """Years covered by the roles, counting overlapping roles once."""
    spans = sorted(e["_span"] for e in entries)
    if not spans:
        return None
    months = 0
    cur_start, cur_end = spans[0]
    for s, e in spans[1:]:
        if s <= cur_end:
            cur_end = max(cur_end, e)
        else:
            months += cur_end - cur_start
            cur_start, cur_end = s, e
    months += cur_end - cur_start
    return round(months / 12, 1)


_STATED = re.compile(r"(\d{1,2}(?:\.\d)?)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:[\w-]+\s+){0,3}experience", re.I)


def stated_experience_years(text: str) -> float | None:
    m = _STATED.search(text[:2000])
    return float(m.group(1)) if m else None


def extract_experience_lines(text: str) -> list[str]:
    out = []
    for line in (ln.strip() for ln in text.splitlines()):
        if line and len(line) <= 140 and _RANGE.search(line) and not _is_education_line(line) and line not in out:
            out.append(line)
    return out[:6]


# ---------------------------------------------------------------- certifications

_CERT_WORD = re.compile(r"\b(?:certified|certification|certificate)\b", re.I)
_CERT_LABEL = re.compile(r"(?:licen[sc]es?\s*(?:&|and)\s*)?(?:certifications?|certificates?|licen[sc]es?)(?:\s*(?:&|and)\s*\w+)?", re.I)


def extract_certifications(text: str) -> list[str]:
    sections = split_sections(text)
    found: list[str] = []

    def add_one(part: str) -> None:
        item = re.sub(r"\s+", " ", re.sub(r"^[\s\-•*·▪●○◦]+", "", part)).strip(" ,;:|-–—")
        if 3 <= len(item) <= 120 and not _CERT_LABEL.fullmatch(item) and item.lower() not in (f.lower() for f in found):
            found.append(item)

    def add(line: str) -> None:
        # A Word table row arrives as "Certifications | AWS Certified ...": the label cell is not a certification.
        for part in line.split(" | "):
            add_one(part)

    for line in sections.get("certifications", []):
        if not _RANGE.search(line) or _CERT_WORD.search(line):
            add(line)
    if not found:  # no certifications section: pick up short lines elsewhere that clearly name one
        for name, lines in sections.items():
            if name in ("summary", "experience", "education"):
                continue
            for line in lines:
                if _CERT_WORD.search(line) and len(line.split()) <= 12:
                    add(line)
    return found[:10]
