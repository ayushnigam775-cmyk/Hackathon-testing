from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_screen_endpoint_detects_job_signals():
    response = client.post(
        "/screen",
        json={
            "message": "Urgent hiring! Pay Rs 500 registration fee for Data Entry Operator. 100% job guarantee."
        }
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["claims"]["registration_fee"] is True
    assert data["claims"]["urgent_hiring"] is True
    assert data["claims"]["guaranteed_job"] is True
    assert data["risk_score"] == 4
    assert data["risk_level"] == "High Risk Signal"


def test_screen_endpoint_rejects_empty_message():
    response = client.post("/screen", json={"message": ""})
    assert response.status_code == 422
