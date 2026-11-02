# Parsing accuracy on the Job4 résumés

Measured 2026-11-02 by `tests/evaluation/parsing_accuracy.py` on the 25 résumés in `uploads/Job4`, whose true contents are known because they were written by hand.

**Overall: 200 of 200 fields read correctly (100.0%). PRD target: at least 90%.**

| Field | Correct | Of | Accuracy |
|---|---|---|---|
| name | 25 | 25 | 100% |
| email | 25 | 25 | 100% |
| phone | 25 | 25 | 100% |
| highest education | 25 | 25 | 100% |
| graduation year | 25 | 25 | 100% |
| years of experience | 25 | 25 | 100% |
| number of dated roles | 25 | 25 | 100% |
| number of certifications | 25 | 25 | 100% |
| listed skills found (recall) | 197 | 197 | 100% |

## History: the first run and what it found

The first run of this check (2026-11-02, before any fix) read **197 of 200 fields (98.5%)** correctly. The misses were all caused by a line that wraps inside the document: three degree lines wrapped before their year, so the graduation year was lost, and two skills wrapped over two lines ("Data" / "Visualization") and were not found. The parser was fixed to join wrapped lines (`parsing.py`, `analyzer.py`, `jd_parser.py`) and each case has a test in `ml-service/tests/`. The 100% below is therefore measured on the same résumés that exposed the faults, so it is a regression check that those faults stay fixed, **not** an estimate of accuracy on new résumés. The 98.5% from the first run is the more honest figure for clean, standard résumés.

## Misses (current run)

None.

## How to read this

- The résumés are **synthetic, clean, single-column documents written by the same person who wrote the parser**. This number shows the parser handles standard résumés; it is an upper bound for real résumés, not an estimate of them.
- Layouts the parser has not been tested on (two columns, tables, graphics, scans, unusual headings) are the likely weak points. Measuring those needs real résumés with known contents.
- The true value of every field comes from the source document, not from the parser. Years of experience counts as correct within 0.3 of the calendar figure; for the résumé with no dates, the figure stated in its summary; for the résumé with no experience, none.
- Skills are scored as recall only (of the skills a résumé lists that the app knows, how many it found), because what counts as a wrong extra skill is not well defined.
