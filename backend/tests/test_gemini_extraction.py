import json
import httpx
from types import SimpleNamespace

import modules.gemini_extraction as gemini_extraction
import modules.gemini_provider as gemini_provider
from modules.gemini_extraction import (
    GeminiClaimProposal,
    GeminiExtractionResponse,
    keep_verifiable_quotes,
)


def test_gemini_response_is_limited_to_known_claim_fields():
    response = GeminiExtractionResponse.model_validate_json(json.dumps({
        "claims": [{
            "field": "salary",
            "value": "INR 50,000 per month",
            "raw_quote": "Salary INR 50,000 per month."
        }]
    }))

    assert response.claims[0].field == "salary"

    try:
        GeminiClaimProposal(
            field="unsupported_field",
            value="anything",
            raw_quote="anything"
        )
    except ValueError:
        pass
    else:
        raise AssertionError("Unsupported claim fields must be rejected")


def test_only_literal_source_quotes_are_accepted():
    source = "BrightPath is hiring in Pune."
    claims = [
        GeminiClaimProposal(
            field="location",
            value="Pune",
            raw_quote="hiring in Pune."
        ),
        GeminiClaimProposal(
            field="location",
            value="Pune",
            raw_quote="Pune is the location."
        ),
    ]

    accepted, discarded_count = keep_verifiable_quotes(source, claims)

    assert len(accepted) == 1
    assert accepted[0].raw_quote == "hiring in Pune."
    assert discarded_count == 1


def test_gemini_client_uses_structured_output_without_network(monkeypatch):
    calls = {}
    fake_interactions = SimpleNamespace(
        create=lambda **kwargs: (
            calls.update(kwargs)
            or SimpleNamespace(output_text=json.dumps({"claims": []}))
        )
    )
    fake_client = SimpleNamespace(interactions=fake_interactions)
    monkeypatch.setattr(gemini_extraction.genai, "Client", lambda **kwargs: fake_client)

    response = gemini_extraction.extract_gemini_claims(
        "Fictional evidence text.",
        "test-only-placeholder",
        "test-model"
    )

    assert response.claims == []
    assert calls["model"] == "test-model"
    assert calls["response_format"]["mime_type"] == "application/json"
    assert "Fictional evidence text." in calls["input"]


def test_provider_uses_bounded_timeout_and_retries_transient_failures(monkeypatch):
    calls = {"count": 0, "client_options": None}

    def create(**kwargs):
        calls["count"] += 1
        if calls["count"] == 1:
            raise httpx.TimeoutException("temporary timeout")
        return SimpleNamespace(output_text=json.dumps({"claims": []}))

    client = SimpleNamespace(
        interactions=SimpleNamespace(create=create),
        close=lambda: None,
    )

    def client_factory(**kwargs):
        calls["client_options"] = kwargs["http_options"]
        return client

    monkeypatch.setenv("GEMINI_TIMEOUT_SECONDS", "2")
    monkeypatch.setattr(gemini_provider.time, "sleep", lambda _seconds: None)

    with gemini_provider.GeminiProvider(
        "test-only-placeholder",
        client_factory=client_factory,
    ) as provider:
        response, token_count = provider.generate_structured(
            model="test-model",
            prompt="Use the supplied test content only.",
            response_model=GeminiExtractionResponse,
        )

    assert response.claims == []
    assert token_count is None
    assert calls["count"] == 2
    assert calls["client_options"].timeout == 2000
    assert calls["client_options"].retry_options.attempts == 1
