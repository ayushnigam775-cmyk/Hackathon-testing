from modules.screening import screen_job_message


def test_screening_with_registration_fee():

    message = "Software Engineer salary Rs 30000 per month. Pay Rs 500 registration fee."

    result = screen_job_message(message)

    assert result["claims"]["registration_fee"] is True
    assert result["risk_score"] == 1
    assert result["risk_level"] == "Needs Review"


def test_screening_without_fee():

    message = "Software Engineer salary Rs 30000 per month. No registration fee."

    result = screen_job_message(message)

    assert result["claims"]["registration_fee"] is False
    assert result["risk_score"] == 0
    assert result["risk_level"] == "Low Risk Signal"

def test_screening_with_application_fee():

    message = "Data Analyst required. Pay Rs 300 application fee."

    result = screen_job_message(message)

    assert result["claims"]["application_fee"] is True
    assert result["risk_score"] == 1
    assert result["risk_level"] == "Needs Review"


def test_screening_with_multiple_fees():

    message = "Pay Rs 500 registration fee and Rs 300 application fee."

    result = screen_job_message(message)

    assert result["claims"]["registration_fee"] is True
    assert result["claims"]["application_fee"] is True
    assert result["risk_score"] == 2
    assert result["risk_level"] == "Needs Review"


def test_screening_with_job_details():

    message = "Python Developer required in Bhopal. Salary Rs 25000 per month. Contact hr@company.com. No registration fee."

    result = screen_job_message(message)

    assert result["claims"]["job_role"] == "python developer"
    assert result["claims"]["location"] == "bhopal"
    assert result["claims"]["email"] == ["hr@company.com"]
    assert result["risk_score"] == 0
    assert result["risk_level"] == "Low Risk Signal"