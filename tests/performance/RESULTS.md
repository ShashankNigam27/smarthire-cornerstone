# Performance results

Measured 2026-10-26 with `node tests/performance/benchmark.mjs`. The numbers come from the real system (API, ML service with the semantic SBERT match on, scoring queue as shipped) running locally against an in-memory MongoDB.

## PRD targets

| Metric | Target | Measured | Result |
|---|---|---|---|
| End-to-end time per resume (upload to scored, idle system), mean | < 5 s | 240 ms | PASS |
| End-to-end time per resume, 95th percentile | < 5 s | 424 ms | PASS |
| Batch of 100 resumes processed | < 3 min | 18.17 s (0 failed) | PASS |

## Detail

| Measurement | Runs | Mean | Median | 95th pct | Slowest |
|---|---|---|---|---|---|
| ML service alone, one resume at a time | 100 | 156 ms | 146 ms | 204 ms | 321 ms |
| Upload to scored, one resume at a time | 15 | 240 ms | 214 ms | 424 ms | 424 ms |
| Read the ranking (100 candidates, 170 KB) | 30 | 17 ms | 15 ms | 25 ms | 38 ms |
| Read the jobs list | 30 | 7 ms | 7 ms | 8 ms | 13 ms |
| Change weights and recompute 100 totals | 10 | 19 ms | 19 ms | 25 ms | 25 ms |
| Open the ranking, 20 people at once | 100 | 197 ms | 201 ms | 281 ms | 306 ms |

- **Batch:** 100 distinct résumés (100 files, mixed PDF and Word) in one upload. The upload request returned in 230 ms; scoring finished 18.17 s after it started, which is 182 ms per résumé or 330 résumés a minute.
- **First-use cost:** the semantic model took 7.22 s to load after the ML service started. The API waits for it, so the first batch after a restart is slower by that much.
- **Scoring concurrency:** the API scores two résumés at a time (`CONCURRENCY` in `server/src/pipeline.js`).

## Environment

- **os:** Windows_NT 10.0.26200
- **cpu:** Intel(R) Core(TM) i5-10500H CPU @ 2.50GHz (12 threads)
- **ramGb:** 16
- **node:** v24.16.0
- **python:** Python 3.11.9

## Read this before quoting the numbers

- The database was a local in-memory MongoDB. Against MongoDB Atlas every database call adds a network round trip (about 25 to 60 ms measured from this machine), and a page makes several calls, so pages that read data will be 100 to 300 ms slower than the table above. Scoring time is dominated by the ML service, so the per-résumé and batch figures change little.
- The machine was also running other applications (browser, editor), so treat the figures as typical for a laptop, not as a clean-room measurement.
- The synthetic résumés are about one page each; very long or scanned (OCR) résumés take longer. Scanned PDFs are read with OCR and were not part of this batch.
- Run it again with `BATCH=100 SINGLES=15 node tests/performance/benchmark.mjs`; the generator is seeded, so the same résumés are produced each time.
