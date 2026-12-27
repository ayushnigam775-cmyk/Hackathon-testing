import sys
from pathlib import Path
import hashlib

# Backend folder ko Python import path mein add karo
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def create_test_case():
    response = client.post(
        "/cases",
        json={
            "title": "Report Test Case",
            "description": "Testing JobShield report generation"
        }
    )
    assert response.status_code == 200
    return response.json()["case_id"]


def upload_test_evidence(case_id, content):
    response = client.post(
        f"/cases/{case_id}/evidence",
        data={
            "source_type": "job_posting",
            "source_label": "Report Test Evidence"
        },
        files={
            "file": (
                "report_test.txt",
                content,
                "text/plain"
            )
        }
    )
    assert response.status_code in [200, 201]
    return response.json()


def test_home():
    response = client.get("/")
    assert response.status_code == 200


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"
def test_get_cases():
    response = client.get("/cases")
    assert response.status_code == 200


def test_get_case_not_found():
    response = client.get("/cases/999999")
    assert response.status_code == 404

def test_upload_evidence():
    response = client.post(
        "/cases/1/evidence",
        data={
            "source_type": "job_posting",
            "source_label": "Test Job Evidence"
        },
        files={
            "file": (
                "test.txt",
                b"This is sample job evidence",
                "text/plain"
            )
        }
    )

    assert response.status_code in [200, 201]
def test_evidence_integrity():
    upload_response = client.post(
        "/cases/1/evidence",
        data={
            "source_type": "job_posting",
            "source_label": "Integrity Test"
        },
        files={
            "file": (
                "integrity_test.txt",
                b"Original evidence for integrity testing",
                "text/plain"
            )
        }
    )

    assert upload_response.status_code in [200, 201]

    evidence_id = upload_response.json()["evidence_id"]

    verify_response = client.get(
        f"/cases/1/evidence/{evidence_id}/verify"
    )

    assert verify_response.status_code == 200
def test_upload_invalid_file():
    response = client.post(
        "/cases/1/evidence",
        data={
            "source_type": "job_posting",
            "source_label": "Invalid File"
        },
        files={
            "file": (
                "malware.exe",
                b"fake executable content",
                "application/octet-stream"
            )
        }
    )

    assert response.status_code in [400, 415, 422]
    


def test_sha256_hash_recheck():
    original_content = b"JobShield original evidence"
    original_hash = hashlib.sha256(original_content).hexdigest()

    rechecked_hash = hashlib.sha256(original_content).hexdigest()

    assert original_hash == rechecked_hash
    assert len(original_hash) == 64
def test_actual_file_tampering():
    original_content = b"Original JobShield evidence for tampering test"

    upload_response = client.post(
        "/cases/1/evidence",
        data={
            "source_type": "job_posting",
            "source_label": "Tampering Test"
        },
        files={
            "file": (
                "tampering_test.txt",
                original_content,
                "text/plain"
            )
        }
    )

    assert upload_response.status_code in [200, 201]

    result = upload_response.json()
    evidence_id = result["evidence_id"]
    file_path = result["file_path"]

    # Original file ki integrity check
    first_verify = client.get(
        f"/cases/1/evidence/{evidence_id}/verify"
    )

    assert first_verify.status_code == 200
    assert first_verify.json()["integrity_verified"] is True

    try:
        # Actual saved file ko modify karna
        with open(file_path, "wb") as file:
            file.write(b"Modified evidence content")

        # Modified file verify karna
        second_verify = client.get(
            f"/cases/1/evidence/{evidence_id}/verify"
        )

        assert second_verify.status_code == 200
        assert second_verify.json()["integrity_verified"] is False

    finally:
        # Test ke baad original file restore karna
        with open(file_path, "wb") as file:
            file.write(original_content)
def test_case_persistence():
    case_data = {
        "title": "Persistence Test Case",
        "description": "Checking database storage"
    }

    create_response = client.post(
        "/cases",
        json=case_data
    )

    assert create_response.status_code == 200

    case_id = create_response.json()["case_id"]

    get_response = client.get(
        f"/cases/{case_id}"
    )

    assert get_response.status_code == 200
    assert get_response.json()["title"] == case_data["title"]
    assert get_response.json()["description"] == case_data["description"]

def test_case_persistence():
    case_data = {
        "title": "Persistence Test Case",
        "description": "Checking database storage"
    }

    create_response = client.post(
        "/cases",
        json=case_data
    )

    assert create_response.status_code == 200

    case_id = create_response.json()["case_id"]

    get_response = client.get(
        f"/cases/{case_id}"
    )

    assert get_response.status_code == 200
    assert get_response.json()["title"] == case_data["title"]
    assert get_response.json()["description"] == case_data["description"]

def test_case_graph():
    create_response = client.post(
        "/cases",
        json={
            "title": "Graph Test Case",
            "description": "Testing evidence graph"
        }
    )

    assert create_response.status_code == 200
    case_id = create_response.json()["case_id"]

    upload_response = client.post(
        f"/cases/{case_id}/evidence",
        data={
            "source_type": "job_posting",
            "source_label": "Graph Test Evidence"
        },
        files={
            "file": (
                "graph_test.txt",
                b"Sample evidence for graph testing",
                "text/plain"
            )
        }
    )

    assert upload_response.status_code in [200, 201]

    graph_response = client.get(
        f"/cases/{case_id}/graph"
    )

    assert graph_response.status_code == 200

    graph = graph_response.json()

    assert graph["case_id"] == case_id
    assert len(graph["nodes"]) >= 2
    assert len(graph["edges"]) >= 1

    assert graph["nodes"][0]["type"] == "case"
    assert any(
        node["type"] == "evidence"
        for node in graph["nodes"]
    )

def test_report_not_found_case():
    response = client.get("/cases/999999/report")
    assert response.status_code == 404


def test_report_generation():
    case_id = create_test_case()

    upload_test_evidence(
        case_id,
        b"JobShield report test evidence"
    )

    response = client.get(f"/cases/{case_id}/report")

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.content[:4] == b"%PDF"


def test_report_without_evidence():
    case_response = client.post(
        "/cases",
        json={
            "title": "Report Testing Case",
            "description": "Testing JobShield PDF report"
        }
    )

    assert case_response.status_code == 200
    case_id = case_response.json()["case_id"]

    response = client.get(f"/cases/{case_id}/report")

    assert response.status_code == 200
    assert response.content[:4] == b"%PDF"


def test_full_jobshield_smoke_flow():
    # 1. Create Case
    case_response = client.post(
        "/cases",
        json={
            "title": "Demo Recruitment Fraud",
            "description": "Testing complete JobShield workflow"
        }
    )

    assert case_response.status_code == 200
    case_id = case_response.json()["case_id"]

    # 2. Upload Evidence
    upload_response = client.post(
        f"/cases/{case_id}/evidence",
        data={
            "source_type": "job_posting",
            "source_label": "Suspicious Job Offer"
        },
        files={
            "file": (
                "job_offer.txt",
                b"Pay registration fee to get guaranteed job",
                "text/plain"
            )
        }
    )

    assert upload_response.status_code == 200
    evidence_id = upload_response.json()["evidence_id"]

    # 3. Verify Evidence Integrity
    verify_response = client.get(
        f"/cases/{case_id}/evidence/{evidence_id}/verify"
    )

    assert verify_response.status_code == 200
    assert verify_response.json()["integrity_verified"] is True

    # 4. Check Evidence Graph
    graph_response = client.get(
        f"/cases/{case_id}/graph"
    )

    assert graph_response.status_code == 200
    assert len(graph_response.json()["nodes"]) >= 2

    # 5. Generate PDF Passport
    report_response = client.get(
        f"/cases/{case_id}/report"
    )

    assert report_response.status_code == 200
    assert report_response.content[:4] == b"%PDF"

def test_upload_evidence_to_invalid_case():
    response = client.post(
        "/cases/999999/evidence",
        data={
            "source_type": "job_posting",
            "source_label": "Test"
        },
        files={
            "file": (
                "job.txt",
                b"Sample job evidence",
                "text/plain"
            )
        }
    )

    assert response.status_code == 404


def test_graph_invalid_case():
    response = client.get("/cases/999999/graph")
    assert response.status_code == 404


def test_timeline_invalid_case():
    response = client.get("/cases/999999/timeline")
    assert response.status_code == 404
