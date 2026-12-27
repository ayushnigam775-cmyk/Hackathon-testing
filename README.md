# JobShield AI

JobShield AI is a candidate-controlled recruitment evidence workspace. It keeps submitted evidence in one case, records source-linked draft claims, compares claims across stages, recommends a safe verification step, and exports an Evidence Passport.

The project follows the master plan's rule: a mismatch is a reason to verify, not proof of fraud. This is a local demo/MVP, not a live fraud verdict service.

## Current MVP

- Create, view, and update recruitment case titles/descriptions in SQLite; metadata updates are recorded in the case audit log.
- Add pasted text, submit a URL without fetching it, import WhatsApp TXT, or upload supported evidence files; evidence records retain a source label, capture time, and SHA-256 integrity hash.
- Deterministically extract supported text claims from pasted evidence and uploaded `.txt` files. Claim quotes are linked to source lines where found.
- Detect English, Hindi-script, and Romanized Hindi/Hinglish input heuristically. Analysis normalization is kept separate from the stored source text.
- Optionally request Gemini structured extraction for readable evidence. This sends the selected, unmasked text to Google only after per-request consent; returned claims are low-confidence drafts and exact source quotes are verified locally.
- Ask a case-scoped evidence assistant questions using local lexical retrieval by default. An individual action can explicitly consent to Gemini embeddings and a grounded draft answer; proposed citations are checked against retrieved source text.
- Inspect chat history and a computed evaluation dashboard, including a small hand-labeled synthetic multilingual regression set, exact-quote/citation rates, latency, and provider-reported token counts when available.
- Review or correct claims; review events are saved to the audit table.
- Inspect each claim's extraction method, confidence, source quote, and review history.
- Compare employer, role, salary, location, recruiter name/contact, email/domain, application URL, interview-stage, urgency, and payment-request claims across evidence. Source labels and timestamps accompany comparisons; missing data is explicitly `not_checked`.
- View source text and evidence hashes from claim/comparison references.
- See a rule-ranked next safe verification step with source references and a payment pause warning when payment claims exist.
- Export a PDF Evidence Passport with evidence hashes and timestamps, claims, source quotes, comparisons, next steps, review history, and technical limitations.
- Use the overview, case explorer, new investigation, evidence timeline, Claim Drift, graph, Evidence Passport, audit log, and settings views.

Salary comparison normalises common formats (including `50k`, `50 hazaar`, and annual LPA values) for comparison. Deterministic screening remains the default; optional Gemini extraction only proposes reviewable claims and never decides the final drift/risk result. A mismatch or payment indicator is not confirmation of fraud.

## Known limitations and planned work

- Gemini extraction requires a locally configured API key and a deliberate per-evidence consent action. It sends full readable evidence text to Google; there is no automatic PII masking. Do not send real personal data unless you have an appropriate lawful basis and consent.
- Case assistant retrieval is limited to readable evidence within the selected case and at most 256 chunks per case. Local lexical retrieval sends no text to Gemini; Gemini embeddings and generation require per-action consent. No external reference corpus is seeded, so the assistant does not claim external company, legal, or market verification.
- The synthetic evaluation set is a regression aid, not a production accuracy estimate. Hallucination rate is not measured without an adjudicated answer benchmark; exact citations alone do not establish that every generated statement is supported.
- There is no OCR, bounding-box viewer, or automatic PDF/image/DOCX text extraction. Supported non-text files can be stored and hashed, but their contents are not interpreted.
- Submitted URLs are stored as text only; the app does not fetch links, resolve redirects, or perform reputation checks. WhatsApp `.txt` is preserved as source text; structured timestamp/sender parsing, `.zip` media import, `.eml` authentication analysis, and the browser clipper are not implemented.
- RDAP, PDF structural analysis, UPI QR, CIN registry checks, cross-case HMAC linking, and live company verification are not implemented.
- The app is for local demonstration and does not yet provide authentication, multi-user isolation, configurable retention/deletion, or a production privacy/security review.
- External legal, government, market, and service claims from the project plan require current primary-source verification before public use.
- Use fictional or consented data only. Do not treat an unverified claim or missing report as proof that an opportunity is safe or fraudulent.

## Run the backend

From `JobShield-Combined/backend`:

```powershell
python -m pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8001
```

The API is available at `http://localhost:8001`; interactive API documentation is at `http://localhost:8001/docs`.

To enable optional Gemini extraction from PowerShell, enter a rotated key at the secure prompt before starting the backend:

```powershell
$secureKey = Read-Host "Gemini API key" -AsSecureString
$env:GEMINI_API_KEY = [System.Net.NetworkCredential]::new("", $secureKey).Password
python -m uvicorn main:app --reload --port 8001
```

The key is only set in that shell process and its child server; closing the shell removes it. Never commit the key or place it in frontend configuration. `GEMINI_MODEL` optionally overrides the default model (`gemini-helium`).

The case assistant uses `GEMINI_EMBEDDING_MODEL` (default `gemini-embedding-001`) and `GEMINI_TIMEOUT_SECONDS` (default `30`, allowed range `1`–`120`) when cloud processing is explicitly requested. Provider status is available at `GET /ai/status`; it never returns the API key.

## Run the frontend

From `JobShield-Combined/frontend`:

```powershell
npm install
npm run dev
```

The frontend defaults to the backend at `http://localhost:8001`. Set `VITE_API_BASE_URL` when using a different API address.

## Tests and checks

From `JobShield-Combined/backend`:

```powershell
python -m pytest -q
```

From `JobShield-Combined/frontend`:

```powershell
npm run lint
npm run build
```

## Core API workflow

1. `POST /cases` creates a case.
2. `POST /cases/{case_id}/evidence/text` or `POST /cases/{case_id}/evidence` adds user-submitted evidence.
3. `POST /cases/{case_id}/evidence/{evidence_id}/extract` creates deterministic draft claims for readable text.
4. With the optional environment configuration and explicit per-request consent, `POST /cases/{case_id}/evidence/{evidence_id}/extract/gemini` proposes additional draft claims.
5. `GET /cases/{case_id}/claims`, `GET /cases/{case_id}/audit`, and `POST /cases/{case_id}/claims/{claim_id}/review` provide the review ledger and history.
6. `POST /cases/{case_id}/compare` compares claims; `GET /cases/{case_id}/next-verification` returns a cautious next step.
7. `GET /cases/{case_id}/evidence/{evidence_id}` retrieves source text for inspection.
8. `GET /cases/{case_id}/report` downloads the Evidence Passport PDF.
9. `POST /cases/{case_id}/assistant/index` prepares case-readable text for retrieval; cloud embeddings require `{"confirm_cloud_processing": true}`.
10. `POST /cases/{case_id}/assistant/chat` accepts a question and an optional per-request `confirm_cloud_processing` consent flag. Without consent, the response is retrieval-only and includes source excerpts.
11. `GET /cases/{case_id}/assistant/history`, `GET /evaluation/metrics`, and `GET /knowledge/status` return case chat history, computed metrics, and the external-reference corpus status.
