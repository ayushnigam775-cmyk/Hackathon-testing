
from modules.extraction import extract_claims


def test_salary_extraction():
    result = extract_claims("Software Engineer salary Rs 30000 per month")
    assert result["salary"] == "rs 30000 per month"


def test_registration_fee_detection():
    result = extract_claims("Pay Rs 500 registration fee")
    assert result["registration_fee"] is True


def test_security_deposit_detection():
    result = extract_claims("Pay Rs 2000 security deposit")
    assert result["security_deposit"] is True


def test_job_role_extraction():
    result = extract_claims("We need a Python Developer")
    assert result["job_role"] == "python developer"


def test_email_extraction():
    result = extract_claims("Send CV to hr@company.com")
    assert result["email"] == ["hr@company.com"]


def test_no_registration_fee():
    result = extract_claims("No registration fee required")
    assert result["registration_fee"] is False


def test_no_security_deposit():
    result = extract_claims("Python Developer required. No security deposit required.")
    assert result["security_deposit"] is False


def test_application_fee_detection():
    result = extract_claims("Pay Rs 300 application fee")
    assert result["application_fee"] is True


def test_no_application_fee():
    result = extract_claims("There is no application fee for this job.")
    assert result["application_fee"] is False


def test_processing_fee_detection():
    result = extract_claims("Pay Rs 250 processing fee")
    assert result["processing_fee"] is True


def test_no_processing_fee():
    result = extract_claims("There is no processing fee for this job.")
    assert result["processing_fee"] is False


def test_conflicting_application_fee():
    result = extract_claims(
        "No application fee is required, but candidates must pay an application fee of Rs 300."
    )
    assert result["application_fee"] is True


def test_conflicting_processing_fee():
    result = extract_claims(
        "No processing fee is required, but candidates must pay a processing fee of Rs 250."
    )
    assert result["processing_fee"] is True


def test_location_extraction():
    result = extract_claims(
        "We are hiring a Python Developer in Bhopal."
    )
    assert result["location"] == "bhopal"


def test_url_extraction():
    result = extract_claims("Apply at https://www.example.com/jobs")
    assert result["url"] == ["https://www.example.com/jobs"]


def test_http_url_extraction():
    result = extract_claims("Visit http://example.com/jobs")
    assert result["url"] == ["http://example.com/jobs"]


def test_url_with_full_stop():
    result = extract_claims("Apply here: https://example.com/jobs.")
    assert result["url"] == ["https://example.com/jobs"]


def test_no_url():
    result = extract_claims("We are hiring a Python Developer in Bhopal.")
    assert result["url"] == []


def test_multiple_urls():
    result = extract_claims(
        "Visit https://company.com and https://jobs.com"
    )
    assert result["url"] == [
        "https://company.com",
        "https://jobs.com"
    ]


def test_hard_negative_registration_fee():
    result = extract_claims(
        "Our company does not charge any registration fee."
    )
    assert result["registration_fee"] is False


def test_anti_scam_advisory_is_not_misread_as_a_fee_request():
    result = extract_claims(
        "Security advisory: do not pay a registration fee to anyone claiming to recruit for us."
    )
    assert result["registration_fee"] is False


def test_registration_fee_request_after_a_negative_advisory_is_detected():
    result = extract_claims(
        "We do not charge a registration fee. However, candidates must pay a registration fee of Rs 500."
    )
    assert result["registration_fee"] is True


def test_hard_negative_application_fee():
    result = extract_claims(
        "Candidates can apply for free. No application fee is required."
    )
    assert result["application_fee"] is False


def test_hard_negative_processing_fee():
    result = extract_claims(
        "There are no processing charges for this recruitment."
    )
    assert result["processing_fee"] is False


def test_hard_negative_security_deposit():
    result = extract_claims(
        "No security deposit is required from selected candidates."
    )
    assert result["security_deposit"] is False


def test_hard_positive_registration_fee():
    result = extract_claims(
        "Candidates must pay a registration fee of Rs 500."
    )
    assert result["registration_fee"] is True


def test_hard_positive_application_fee():
    result = extract_claims(
        "Applicants must pay an application fee of Rs 300."
    )
    assert result["application_fee"] is True


def test_hard_positive_processing_fee():
    result = extract_claims(
        "Pay processing charges of Rs 250."
    )
    assert result["processing_fee"] is True


def test_hard_positive_security_deposit():
    result = extract_claims(
        "A security deposit is required from every candidate."
    )
    assert result["security_deposit"] is True


def test_empty_message():
    result = extract_claims("")
    assert result["salary"] is None
    assert result["email"] == []
    assert result["url"] == []


def test_whitespace_message():
    result = extract_claims("     ")
    assert result["salary"] is None
    assert result["job_role"] is None


def test_uppercase_message():
    result = extract_claims(
        "WE ARE HIRING A PYTHON DEVELOPER IN BHOPAL"
    )
    assert result["job_role"] == "python developer"
    assert result["location"] == "bhopal"


def test_multiple_emails():
    result = extract_claims(
        "Contact hr@company.com or jobs@company.com"
    )
    assert result["email"] == [
        "hr@company.com",
        "jobs@company.com"
    ]
def test_salary_inr_extraction():
    result = extract_claims("Salary: INR 25000 per month")
    assert result["salary"] == "inr 25000 per month"


def test_salary_lpa_extraction():
    result = extract_claims("CTC is Rs 5 LPA")
    assert result["salary"] == "rs 5 lpa"


def test_stipend_extraction():
    result = extract_claims("Stipend Rs 15000 per month")
    assert result["salary"] == "rs 15000 per month"


def test_salary_not_mentioned():
    result = extract_claims("We are hiring a Python Developer.")
    assert result["salary"] is None
def test_rupee_symbol_salary():
    result = extract_claims("Salary is ₹25000 per month")
    assert result["salary"] is not None


def test_monthly_salary():
    result = extract_claims("Salary 25000 monthly")
    assert result["salary"] is not None


def test_lpa_without_rs():
    result = extract_claims("CTC 5 LPA")
    assert result["salary"] is not None


def test_salary_20k():
    result = extract_claims("Salary is 20k")
    assert result["salary"] is not None


def test_salary_normalized_20k():
    result = extract_claims("Salary is 20k")
    assert result["salary_normalized"] == 20000


def test_hinglish_hazaar_salary_extraction():
    result = extract_claims("Salary 50 hazaar per month")
    assert result["salary"] == "50 hazaar per month"
    assert result["salary_normalized"] == 50000
    assert result["salary_period"] == "monthly"


def test_salary_normalized_lpa():
    result = extract_claims("CTC 5 LPA")
    assert result["salary_normalized"] == 500000


def test_salary_normalized_monthly():
    result = extract_claims("Salary 25000 monthly")
    assert result["salary_normalized"] == 25000  

def test_salary_normalized_rupees():
    result = extract_claims("Salary is ₹25000 per month")
    assert result["salary_normalized"] == 25000

def test_salary_period_yearly():
    result = extract_claims("CTC 5 LPA")
    assert result["salary_period"] == "yearly"


def test_salary_period_monthly():
    result = extract_claims("Salary 25000 monthly")
    assert result["salary_period"] == "monthly"


def test_salary_period_not_mentioned():
    result = extract_claims("Salary is 20k")
    assert result["salary_period"] is None

def test_salary_period_rupees_monthly():
    result = extract_claims("Salary is ₹25000 per month")
    assert result["salary_normalized"] == 25000
    assert result["salary_period"] == "monthly"

def test_salary_normalized_yearly():
    result = extract_claims("Salary Rs 30000 per year")
    assert result["salary_normalized"] == 30000
    assert result["salary_period"] == "yearly"

def test_salary_with_comma():
    result = extract_claims("Salary is Rs 30,000 per month")
    assert result["salary_normalized"] == 30000
    assert result["salary_period"] == "monthly"

def test_salary_normalization_when_missing():
    result = extract_claims("We are hiring a Python Developer.")

    assert result["salary"] is None
    assert result["salary_normalized"] is None
    assert result["salary_period"] is None

def test_registration_fee_not_required():
    result = extract_claims(
        "Registration fee is not required for this job."
    )
    assert result["registration_fee"] is False

def test_registration_fee_mixed_statement():
    result = extract_claims(
        "No registration fee is required, but pay Rs 500 for training."
    )
    assert result["registration_fee"] is False

def test_data_scientist_extraction():
    result = extract_claims("ABC Company is hiring Data Scientists.")
    assert result["job_role"] == "data scientist"


def test_ai_engineer_extraction():
    result = extract_claims("ABC Company is hiring AI Engineers.")
    assert result["job_role"] == "ai engineer"


def test_java_developer_extraction():
    result = extract_claims("ABC Company is hiring Java Developers.")
    assert result["job_role"] == "java developer"


def test_full_stack_developer_extraction():
    result = extract_claims("ABC Company is hiring Full Stack Developers.")
    assert result["job_role"] == "full stack developer"


def test_cybersecurity_analyst_extraction():
    result = extract_claims("ABC Company is hiring Cybersecurity Analysts.")
    assert result["job_role"] == "cybersecurity analyst"

def test_software_engineer_extraction():
    result = extract_claims("ABC Company is hiring Software Engineers.")
    assert result["job_role"] == "software engineer"


def test_data_analyst_extraction():
    result = extract_claims("ABC Company is hiring Data Analysts.")
    assert result["job_role"] == "data analyst"


def test_python_developer_extraction():
    result = extract_claims("ABC Company is hiring Python Developers.")
    assert result["job_role"] == "python developer"


def test_web_developer_extraction():
    result = extract_claims("ABC Company is hiring Web Developers.")
    assert result["job_role"] == "web developer"


def test_machine_learning_engineer_extraction():
    result = extract_claims("ABC Company is hiring Machine Learning Engineers.")
    assert result["job_role"] == "machine learning engineer"


def test_hr_executive_extraction():
    result = extract_claims("ABC Company is hiring HR Executives.")
    assert result["job_role"] == "hr executive"


def test_data_entry_operator_extraction():
    result = extract_claims("ABC Company is hiring Data Entry Operators.")
    assert result["job_role"] == "data entry operator"
