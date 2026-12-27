import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

import main as main_module
from main import app
from modules.gemini_provider import GroundedAnswer, GroundedCitation


client = TestClient(app)


def create_case(title):
    response = client.post("/cases", json={
        "title": title,
        "description": "Case-scoped assistant test",
    })
    assert response.status_code == 200
    return response.json()["case_id"]


def test_case_assistant_retrieves_only_selected_case_evidence():
    first_case = create_case("Assistant source case")
    second_case = create_case("Isolated empty case")
    evidence = client.post(
        f"/cases/{first_case}/evidence/text",
        json={
            "source_type": "job_post",
            "source_label": "Offer message",
            "raw_text": (
                "The stated monthly salary is INR 52,000 for the Data Analyst role."
            ),
        },
    )
    assert evidence.status_code == 200

    first_answer = client.post(
        f"/cases/{first_case}/assistant/chat",
        json={"question": "What monthly salary does the message state?"},
    )
    assert first_answer.status_code == 200
    first_payload = first_answer.json()
    assert first_payload["mode"] == "retrieval_only"
    assert first_payload["citations"][0]["evidence_id"] == evidence.json()["evidence_id"]
    assert "52,000" in first_payload["answer"]

    second_answer = client.post(
        f"/cases/{second_case}/assistant/chat",
        json={"question": "What monthly salary does the message state?"},
    )
    assert second_answer.status_code == 200
    assert second_answer.json()["mode"] == "no_relevant_evidence"
    assert second_answer.json()["citations"] == []

    first_history = client.get(f"/cases/{first_case}/assistant/history").json()
    second_history = client.get(f"/cases/{second_case}/assistant/history").json()
    assert [message["role"] for message in first_history["messages"]] == [
        "user",
        "assistant",
    ]
    assert second_history["messages"][0]["content"] == (
        "What monthly salary does the message state?"
    )
    assert "52,000" not in second_history["messages"][1]["content"]


def test_assistant_index_defaults_to_local_and_provider_requires_explicit_consent():
    case_id = create_case("Local index test")
    client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "email",
            "source_label": "Recruiter email",
            "raw_text": "The interview will be held in Pune.",
        },
    )

    indexed = client.post(
        f"/cases/{case_id}/assistant/index",
        json={},
    )
    assert indexed.status_code == 200
    assert indexed.json()["method"] == "local_lexical"
    assert indexed.json()["embeddings_created"] == 0

    status = client.get("/knowledge/status")
    assert status.status_code == 200
    assert status.json()["status"] == "unseeded"


def test_evaluation_metrics_are_computed_and_do_not_claim_hallucination_rate():
    response = client.get("/evaluation/metrics")
    assert response.status_code == 200
    data = response.json()
    assert data["benchmark"]["sample_count"] >= 6
    assert 0 <= data["benchmark"]["binary_claim_metrics"]["f1"] <= 1
    assert data["runtime"]["hallucination_rate"] is None
    assert "reported_assistant_tokens" in data["runtime"]


def test_unverifiable_model_citations_fall_back_to_source_excerpts(monkeypatch):
    case_id = create_case("Citation validation case")
    evidence = client.post(
        f"/cases/{case_id}/evidence/text",
        json={
            "source_type": "chat",
            "source_label": "Recruiter chat",
            "raw_text": "The stated monthly salary is INR 40,000.",
        },
    )
    evidence_id = evidence.json()["evidence_id"]

    class FakeProvider:
        def __init__(self, _api_key):
            pass

        def __enter__(self):
            return self

        def __exit__(self, _exc_type, _exc_value, _traceback):
            return None

        def embed_texts(self, _texts, *, task_type):
            return [[1.0, 0.0]], 2

        def generate_grounded_answer(self, *, question, passages):
            return GroundedAnswer(
                answer="This model statement is not supported by the source.",
                citations=[
                    GroundedCitation(
                        evidence_id=evidence_id,
                        quote="This invented quote is not in the source.",
                    )
                ],
            ), 3

    monkeypatch.setenv("GEMINI_API_KEY", "test-only-placeholder")
    monkeypatch.setattr(main_module, "GeminiProvider", FakeProvider)

    response = client.post(
        f"/cases/{case_id}/assistant/chat",
        json={
            "question": "What salary is stated?",
            "confirm_cloud_processing": True,
        },
    )

    assert response.status_code == 200
    result = response.json()
    assert result["mode"] == "citation_rejected_fallback"
    assert "not supported by the source" not in result["answer"]
    assert "INR 40,000" in result["answer"]
    assert result["citations"][0]["quote"] == "The stated monthly salary is INR 40,000."
