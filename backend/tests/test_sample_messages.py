
import json
from modules.screening import screen_job_message


sample_messages = [
    "ABC Technologies is hiring Python Developers in Bhopal. Salary Rs 30000 per month.",
    "Urgent hiring! Pay Rs 500 registration fee for Data Entry Operator.",
    "100% job guarantee! Pay Rs 2000 processing fee for Software Engineer.",
    "XYZ Solutions is hiring Data Analysts. No registration fee. Apply at https://example.com/job",
    "Immediate joining for Web Developer. Pay Rs 1000 application fee.",
    "Hiring Machine Learning Engineer in Pune. Salary 8 LPA. Contact hr@example.com.",
    "Guaranteed job and confirmed selection. Pay Rs 5000 security deposit.",
    "We are hiring Java Developers in Indore. No application fee.",
    "Hurry up! Limited vacancies for AI Engineer. WhatsApp: +91 9876543210",
    "ABC Technologies is recruiting Cybersecurity Analysts in Delhi. Salary Rs 50000 per month."
]


def test_ten_sample_messages():
    assert len(sample_messages) == 10

    for message in sample_messages:
        result = screen_job_message(message)

        assert "claims" in result
        assert "risk_score" in result
        assert "risk_level" in result

        # Verify JSON serialization
        json_output = json.dumps(result)
        assert isinstance(json_output, str)
