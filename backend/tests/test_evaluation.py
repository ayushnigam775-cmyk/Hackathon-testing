from modules.evaluation import evaluate_message


def test_no_risk_signals():
    claims = {
        "registration_fee": False,
        "application_fee": False,
        "processing_fee": False,
        "security_deposit": False
    }

    assert evaluate_message(claims) == 0

def test_registration_fee_risk():
    claims = {
        "registration_fee": True,
        "application_fee": False,
        "processing_fee": False,
        "security_deposit": False
    }

    assert evaluate_message(claims) == 1

def test_application_fee_risk():
    claims = {
        "registration_fee": False,
        "application_fee": True,
        "processing_fee": False,
        "security_deposit": False
    }

    assert evaluate_message(claims) == 1

def test_processing_fee_risk():
    claims = {
        "registration_fee": False,
        "application_fee": False,
        "processing_fee": True,
        "security_deposit": False
    }

    assert evaluate_message(claims) == 1

def test_security_deposit_risk():
    claims = {
        "registration_fee": False,
        "application_fee": False,
        "processing_fee": False,
        "security_deposit": True
    }

    assert evaluate_message(claims) == 1

def test_multiple_risk_signals():
    claims = {
        "registration_fee": True,
        "application_fee": True,
        "processing_fee": True,
        "security_deposit": True
    }

    assert evaluate_message(claims) == 4

from modules.evaluation import classify_risk


def test_low_risk_classification():
    assert classify_risk(0) == "Low Risk Signal"


def test_needs_review_classification():
    assert classify_risk(2) == "Needs Review"


def test_high_risk_classification():
    assert classify_risk(4) == "High Risk Signal"

def test_needs_review_at_score_1():
    assert classify_risk(1) == "Needs Review"


def test_high_risk_at_score_3():
    assert classify_risk(3) == "High Risk Signal"