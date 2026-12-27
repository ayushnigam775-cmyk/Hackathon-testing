# JobShield AI - Testing Report

## Latest automated run

- Command: `python -m pytest -q` from `backend/`
- Result: 114 passed, 0 failed
- Framework: Pytest
- One upstream Starlette/httpx deprecation warning was emitted by `TestClient`; it did not affect test results.

## Covered areas

- Rule-based extraction, salary normalization (including Hinglish values), fee signals, screening, and evaluation.
- FastAPI health, case/evidence intake, source and integrity checks, claim extraction/review, comparison, next verification, graph, and PDF report endpoints.
- Hard-negative advisory handling, source-linked quotes, idempotent extraction, visible `not_checked` states, and no false payment pause when no payment claim exists.
- Optional Gemini extraction consent/configuration checks, structured response validation, and exact-quote filtering. Gemini tests use a mocked client and make no external API calls.

## Frontend validation

- `npm run lint`: passed.
- `npm run build`: passed.

## Important limitations

- The metrics above describe automated tests, not real-world accuracy or fraud-detection performance.
- Deterministic extraction is the default. Optional Gemini extraction sends selected readable text to Google only after per-request consent; output remains low-confidence draft claims with locally verified source quotes. OCR and automatic PDF/image/DOCX reading are not implemented.
- File hashes support integrity comparison only. They do not prove truth, authorship, or legal admissibility.
- Claim differences and fee indicators are verification signals, not proof of fraud. Users should independently confirm details through official channels.
