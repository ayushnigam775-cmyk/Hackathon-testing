import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
import main as main_module
from main import app
from modules.claim_drift import normalise_value
from modules.gemini_extraction import GeminiClaimProposal, GeminiExtractionResponse

client = TestClient(app)


def create_case(title="BrightPath Technologies"):
    response = client.post("/cases", json={
        "title": title,
        "description": "Canonical fictional recruitment journey"
    })
    assert response.status_code == 200
    return response.json()["case_id"]


def test_case_metadata_can_be_updated_and_audited():
    case_id = create_case("Original title")
    response = client.put(
        f"/cases/{case_id}",
        json={
            "title": "Updated title",
            "description": "Updated recruitment case details"
        }
    )
    assert response.status_code == 200
    assert response.json()["title"] == "Updated title"
    assert response.json()["description"] == "Updated recruitment case details"

    case = client.get(f"/cases/{case_id}")
    assert case.status_code == 200
    assert case.json()["title"] == "Updated title"
    audit = client.get(f"/cases/{case_id}/audit")
    assert any(
        event["event_type"] == "case_metadata_updated"
        for event in audit.json()["events"]
    )


def test_text_evidence_extract_review_compare_and_next_check():
    case_id = create_case()

    first = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "job_post",
            "source_label": "BrightPath job post",
            "raw_text": (
                "BrightPath Technologies is hiring a Data Analyst in Pune. "
                "Salary INR 30000 per month.\n"
                "Recruiter name: Neha Shah\n"
                "Recruiter contact: +91 9876543210\n"
                "Email: careers@brightpath.example\n"
                "Apply at https://brightpath-careers.example/jobs\n"
                "Interview stages: recruiter screening then technical round"
            )
        }
    )
    assert first.status_code == 200
    first_id = first.json()["evidence_id"]

    second = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "chat",
            "source_label": "Recruiter chat",
            "raw_text": (
                "BrightPath Tech Solutions hiring a Data Analyst. "
                "Salary INR 45000 per month. Pay Rs 500 registration fee.\n"
                "Recruiter name: Arjun Rao\n"
                "Recruiter contact: +91 9123456780\n"
                "Email: hiring@brightpath-hiring.example\n"
                "Apply at https://brightpath-hiring.example/jobs\n"
                "Interview stages: direct offer without a technical round"
            )
        }
    )
    assert second.status_code == 200
    second_id = second.json()["evidence_id"]

    first_extract = client.post(
        f"/cases/{case_id}/evidence/{first_id}/extract"
    )
    second_extract = client.post(
        f"/cases/{case_id}/evidence/{second_id}/extract"
    )
    assert first_extract.status_code == 200
    assert second_extract.status_code == 200

    claims = client.get(f"/cases/{case_id}/claims")
    assert claims.status_code == 200
    assert len(claims.json()["claims"]) >= 4

    comparison = client.post(f"/cases/{case_id}/compare")
    assert comparison.status_code == 200
    comparisons = comparison.json()["comparisons"]
    mismatched_fields = {
        item["field"] for item in comparisons if item["status"] == "mismatch"
    }
    assert {
        "employer_name",
        "salary",
        "recruiter_name",
        "recruiter_contact",
        "email_domain",
        "apply_url",
        "interview_stages",
    }.issubset(mismatched_fields)
    salary_drift = next(item for item in comparisons if item["field"] == "salary")
    assert salary_drift["before_source_label"] == "BrightPath job post"
    assert salary_drift["after_source_label"] == "Recruiter chat"
    assert salary_drift["before_captured_at"]
    assert salary_drift["after_captured_at"]

    next_check = client.get(f"/cases/{case_id}/next-verification")
    assert next_check.status_code == 200
    assert next_check.json()["pause_check"] is True
    assert next_check.json()["recommendation"]["priority"] == "pause_before_payment"
    supporting_sources = next_check.json()["recommendation"]["evidence_refs"]
    assert len(supporting_sources) == 1
    assert supporting_sources[0]["evidence_id"] == second_id
    assert supporting_sources[0]["source_label"] == "Recruiter chat"
    assert supporting_sources[0]["captured_at"]


def test_claim_review_and_feedback_are_audited():
    case_id = create_case("Claim review test")
    evidence = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "job_post",
            "source_label": "Test post",
            "raw_text": "BrightPath Technologies is hiring a Python Developer in Pune."
        }
    )
    evidence_id = evidence.json()["evidence_id"]
    extracted = client.post(
        f"/cases/{case_id}/evidence/{evidence_id}/extract"
    )
    assert extracted.status_code == 200
    claims = extracted.json()["claims"]
    assert claims

    claim_id = claims[0]["claim_id"]
    reviewed = client.post(
        f"/cases/{case_id}/claims/{claim_id}/review",
        json={"status": "user-reported", "corrected_value": "Corrected value"}
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["status"] == "user-reported"

    feedback = client.post("/feedback", json={
        "claim_id": claim_id,
        "corrected_value": "Reviewed by user",
        "comment": "OCR correction"
    })
    assert feedback.status_code == 200
    assert feedback.json()["status"] == "user-reported"
    audit = client.get(f"/cases/{case_id}/audit")
    assert audit.status_code == 200
    assert any("Corrected value" in event["details"] for event in audit.json()["events"])


def test_source_proof_is_retrievable_and_extraction_is_idempotent():
    case_id = create_case("Source proof test")
    evidence = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "job_post",
            "source_label": "Original post",
            "raw_text": "BrightPath Technologies is hiring a Data Analyst in Pune.\nSalary INR 30000 per month."
        }
    )
    evidence_id = evidence.json()["evidence_id"]
    endpoint = f"/cases/{case_id}/evidence/{evidence_id}/extract"
    first_extract = client.post(endpoint)
    second_extract = client.post(endpoint)

    assert first_extract.status_code == 200
    assert second_extract.status_code == 200
    assert [item["claim_id"] for item in first_extract.json()["claims"]] == [
        item["claim_id"] for item in second_extract.json()["claims"]
    ]

    claims = client.get(f"/cases/{case_id}/claims").json()["claims"]
    salary_claim = next(claim for claim in claims if claim["field"] == "salary")
    assert salary_claim["raw_quote"] == "Salary INR 30000 per month."
    assert salary_claim["source_label"] == "Original post"
    assert salary_claim["captured_at"]

    source = client.get(f"/cases/{case_id}/evidence/{evidence_id}")
    assert source.status_code == 200
    assert source.json()["text_available"] is True
    assert "Salary INR 30000 per month." in source.json()["raw_text"]


def test_missing_comparison_data_is_not_checked_and_does_not_show_pause_badge():
    case_id = create_case("Unknowns stay visible")
    evidence = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "job_post",
            "source_label": "One source only",
            "raw_text": "BrightPath Technologies is hiring a Python Developer."
        }
    )
    client.post(
        f"/cases/{case_id}/evidence/{evidence.json()['evidence_id']}/extract"
    )

    comparison = client.post(f"/cases/{case_id}/compare")
    statuses = {item["field"]: item["status"] for item in comparison.json()["comparisons"]}
    assert statuses["salary"] == "not_checked"
    assert statuses["payment_request"] == "not_checked"

    next_check = client.get(f"/cases/{case_id}/next-verification")
    assert next_check.json()["pause_check"] is False


def test_salary_comparison_normalises_hinglish_and_yearly_values():
    assert normalise_value("salary", "50 hazaar per month") == "50000"
    assert normalise_value("salary", "5 LPA") == normalise_value(
        "salary", "INR 41,667 per month"
    )


def test_url_evidence_is_stored_verbatim_and_not_opened():
    case_id = create_case("URL evidence")
    submitted_url = "https://brightpath.example/jobs/data-analyst?ref=chat"
    response = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "url",
            "source_label": "Recruitment listing",
            "raw_text": submitted_url,
        }
    )
    assert response.status_code == 200
    evidence_id = response.json()["evidence_id"]

    source = client.get(f"/cases/{case_id}/evidence/{evidence_id}")
    assert source.status_code == 200
    assert source.json()["raw_text"] == submitted_url
    assert source.json()["source_type"] == "url"

    extracted = client.post(
        f"/cases/{case_id}/evidence/{evidence_id}/extract"
    )
    assert extracted.status_code == 200
    claim = next(item for item in extracted.json()["claims"] if item["field"] == "apply_url")
    assert claim["value"] == submitted_url
    assert claim["raw_quote"] == submitted_url


def test_deterministic_extractor_records_recruiter_and_interview_claims():
    case_id = create_case("Recruiter metadata")
    evidence = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "chat",
            "source_label": "Recruiter message",
            "raw_text": (
                "Recruiter name: Riya Sharma\n"
                "Recruiter contact: +91 9876543210\n"
                "Reply at Riya@BrightPath.example\n"
                "Interview stages: HR screening then technical round"
            ),
        }
    )
    evidence_id = evidence.json()["evidence_id"]
    extracted = client.post(
        f"/cases/{case_id}/evidence/{evidence_id}/extract"
    )
    assert extracted.status_code == 200
    claims = {item["field"]: item for item in extracted.json()["claims"]}
    assert claims["recruiter_name"]["value"] == "Riya Sharma"
    assert claims["recruiter_contact"]["value"] == "+91 9876543210"
    assert claims["email_domain"]["value"] == "brightpath.example"
    assert claims["interview_stages"]["value"] == "Interview stages: HR screening then technical round"
    assert all(claim["raw_quote"] for claim in claims.values())


def test_gemini_extraction_requires_consent_and_configuration(monkeypatch):
    case_id = create_case("Gemini consent")
    evidence = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "job_post",
            "source_label": "Fictional test post",
            "raw_text": "BrightPath is hiring a Data Analyst in Pune."
        }
    )
    evidence_id = evidence.json()["evidence_id"]
    endpoint = f"/cases/{case_id}/evidence/{evidence_id}/extract/gemini"
    monkeypatch.setenv("GEMINI_API_KEY", "test-only-placeholder")

    denied = client.post(endpoint, json={"confirm_cloud_processing": False})
    assert denied.status_code == 403

    monkeypatch.delenv("GEMINI_API_KEY")
    unconfigured = client.post(endpoint, json={"confirm_cloud_processing": True})
    assert unconfigured.status_code == 503


def test_gemini_endpoint_saves_only_quoted_draft_claims_and_avoids_duplicates(monkeypatch):
    case_id = create_case("Gemini draft claims")
    source_text = "BrightPath is hiring in Pune. Salary INR 50000 per month."
    evidence = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "job_post",
            "source_label": "Fictional test post",
            "raw_text": source_text
        }
    )
    evidence_id = evidence.json()["evidence_id"]
    endpoint = f"/cases/{case_id}/evidence/{evidence_id}/extract/gemini"
    monkeypatch.setenv("GEMINI_API_KEY", "test-only-placeholder")
    monkeypatch.setattr(
        main_module,
        "extract_gemini_claims",
        lambda *args: GeminiExtractionResponse(claims=[
            GeminiClaimProposal(
                field="salary",
                value="INR 50000 per month",
                raw_quote="Salary INR 50000 per month."
            ),
            GeminiClaimProposal(
                field="employer_name",
                value="BrightPath",
                raw_quote="BrightPath is a verified employer."
            ),
        ])
    )

    first = client.post(endpoint, json={"confirm_cloud_processing": True})
    assert first.status_code == 200
    assert len(first.json()["claims"]) == 1
    assert first.json()["claims"][0]["status"] == "draft"
    assert first.json()["discarded_unquoted_claims"] == 1

    repeated = client.post(endpoint, json={"confirm_cloud_processing": True})
    assert repeated.status_code == 200
    assert repeated.json()["claims"] == []
    assert repeated.json()["skipped_duplicate_fields"] == 1
