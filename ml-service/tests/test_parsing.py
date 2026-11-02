from datetime import date

import pytest

from analyzer import guess_name
from parsing import (
    UnreadableResume,
    detect_level,
    extract_contact,
    extract_education_details,
    extract_experience_details,
    read_document,
    stated_experience_years,
    total_experience_years,
)

from conftest import make_docx, make_pdf, resume_text


# ---------------------------------------------------------------- education level
@pytest.mark.parametrize(
    "line, level",
    [
        ("B.Tech Computer Science, IIT Indore, 2019", "bachelor"),
        ("Bachelor of Science in Physics", "bachelor"),
        ("B.E. Civil Engineering, Shri Vaishnav Institute of Technology, 2025", "bachelor"),
        ("B.Des Visual Communication, St. Paul College, Bhopal, 2024", "bachelor"),
        ("BCA, Devi Ahilya University, 2022", "bachelor"),
        ("M.Tech Data Science, NIT Bhopal, 2022", "master"),
        ("MBA, IIM Indore, 2021", "master"),
        ("M.Des Interaction Design, 2023", "master"),
        ("PhD in Machine Learning, 2020", "phd"),
        ("Diploma in Computer Engineering, 2018", "diploma"),
        ("Led a team of five engineers", None),
    ],
)
def test_detect_level(line, level):
    assert detect_level(line) == level


def test_highest_education_wins():
    text = "Education\nB.Tech Computer Science, IIT Indore, 2017\nM.Tech Data Science, IIT Bombay, 2019"
    details, highest = extract_education_details(text)
    assert highest == "master"
    assert len(details) == 2


def test_phd_in_a_summary_sentence_is_not_a_degree():
    text = "Summary\nWorked closely with PhD researchers on a long running data platform for several enterprise clients across many regions.\nSkills\nPython"
    _details, highest = extract_education_details(text)
    assert highest is None


def test_education_entry_reports_institution_and_year():
    details, _ = extract_education_details("Education\nB.Tech Computer Science, Indian Institute of Technology Indore, 2019")
    assert details[0]["level"] == "bachelor"
    assert details[0]["year"] == 2019
    assert "Indore" in details[0]["institution"]


# ---------------------------------------------------------------- contact
def test_contact_extracts_email_and_indian_phone():
    contact = extract_contact("Asha | +91 98765 43210 | asha.verma@example.com | github.com/asha")
    assert contact["email"] == "asha.verma@example.com"
    assert contact["phone"].replace(" ", "") == "+919876543210"
    assert any("github.com/asha" in link for link in contact["links"])


def test_contact_missing_is_none():
    contact = extract_contact("Just some text with nothing to find")
    assert contact["email"] is None and contact["phone"] is None


# ---------------------------------------------------------------- names
@pytest.mark.parametrize(
    "text, expected",
    [
        ("Asha Verma\nIndore | asha@example.com", "Asha Verma"),
        ("ASHA VERMA\nIndore | asha@example.com", "Asha Verma"),
        ("Resume\nRohit Kumar Sharma\nrohit@example.com", "Rohit Kumar Sharma"),
        ("Mansi\nUjjain, Madhya Pradesh | +91 88617 14908 | mansi44@example.com\nSummary", "Mansi"),
        ("Summary\nExperienced engineer\nSkills", None),
        ("Curriculum Vitae\nSummary\nSkills", None),
    ],
)
def test_guess_name(text, expected):
    assert guess_name(text) == expected


def test_single_word_heading_is_not_a_name():
    # Only the very first line, and only with contact details under it, counts as a one-word name.
    assert guess_name("Experience\nBackend work for five years\nSkills") is None
    assert guess_name("Intro\nSome text\nMansi\nmansi@example.com") is None


# ---------------------------------------------------------------- experience
TODAY = date(2026, 6, 15)


def test_experience_years_from_dated_roles():
    text = "Experience\nBackend Engineer, Orbit Labs, Jan 2020 - Dec 2023\nIntern, Pixel Works, Jun 2019 - Aug 2019"
    entries = extract_experience_details(text, TODAY)
    years = total_experience_years(entries)
    assert len(entries) == 2
    assert years == pytest.approx(4.2, abs=0.2)


def test_overlapping_roles_are_counted_once():
    text = "Experience\nEngineer, Alpha Corp, Jan 2020 - Dec 2021\nConsultant, Beta Corp, Jan 2021 - Dec 2022"
    years = total_experience_years(extract_experience_details(text, TODAY))
    assert years == pytest.approx(3.0, abs=0.1)


def test_present_uses_todays_date():
    entries = extract_experience_details("Experience\nSoftware Engineer, Gamma Ltd, Jan 2024 - Present", TODAY)
    assert total_experience_years(entries) == pytest.approx(2.5, abs=0.1)


def test_no_dates_means_no_years():
    assert total_experience_years(extract_experience_details("Experience\nBuilt things for a living", TODAY)) is None


def test_stated_years_fallback():
    assert stated_experience_years("Backend engineer with 6 years of hands-on experience") == 6
    assert stated_experience_years("No numbers here") is None


def test_degree_line_is_not_a_job():
    text = "Experience\nB.Tech Computer Science, IIT Indore, 2015 - 2019"
    assert extract_experience_details(text, TODAY) == []


# ---------------------------------------------------------------- reading files
def test_reads_pdf_and_docx_to_the_same_text():
    text = resume_text()
    pdf = read_document(make_pdf(text), "a.pdf")
    word = read_document(make_docx(text), "a.docx")
    assert pdf.file_type == "pdf" and word.file_type == "docx"
    for doc in (pdf, word):
        assert "Asha Verma" in doc.text
        assert "FastAPI" in doc.text


def test_garbage_bytes_are_rejected():
    with pytest.raises(UnreadableResume):
        read_document(b"this is not a resume", "resume.pdf")


def test_empty_pdf_is_rejected():
    import pymupdf

    doc = pymupdf.open()
    doc.new_page()
    data = doc.tobytes()
    with pytest.raises(UnreadableResume):
        read_document(data, "blank.pdf")


# ---------------------------------------------------------------- lines that wrap in the document
def test_degree_line_wrapped_before_its_year_keeps_the_year():
    text = "Education\nB.Tech Computer Science and Engineering, Shri Govindram Seksaria Institute of Technology and Science,\nIndore, 2023\nCGPA 7.8/10"
    details, highest = extract_education_details(text)
    assert highest == "bachelor"
    assert details[0]["year"] == 2023
    assert "Indore" in details[0]["text"]


def test_a_comma_line_before_a_heading_is_not_glued_to_it():
    text = "Education\nB.Tech Computer Science, IIT Indore, 2019,\nSkills\nPython"
    details, _ = extract_education_details(text)
    assert details[0]["year"] == 2019
    assert "Skills" not in details[0]["text"]


def test_degree_line_wrapped_in_the_middle_of_a_name_keeps_the_year():
    text = "Education\nB.Tech Computer Engineering, Zakir Husain College of Engineering and Technology, Aligarh Muslim\nUniversity, 2021\nCGPA 7.7/10"
    details, _ = extract_education_details(text)
    assert details[0]["year"] == 2021
    assert "Aligarh Muslim University" in details[0]["text"]
