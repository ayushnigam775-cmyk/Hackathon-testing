import re


def normalise_value(field, value):
    if value is None:
        return None

    text = str(value).strip().lower()
    if field in {"salary", "salary_normalized", "salary_monthly_inr"}:
        match = re.search(
            r"(\d+(?:,\d{3})*(?:\.\d+)?)\s*(lpa|lakhs?|lacs?|k|thousand|hazaar)?",
            text,
        )
        if match:
            amount = float(match.group(1).replace(",", ""))
            unit = match.group(2)
            if unit == "lpa":
                amount *= 100000
            elif unit in {"lakh", "lakhs", "lac", "lacs"}:
                amount *= 100000
            elif unit in {"k", "thousand", "hazaar"}:
                amount *= 1000
            if unit == "lpa" or any(
                period in text for period in ("per year", "/year", "yearly", "annual")
            ):
                amount /= 12
            return str(round(amount))
        return " ".join(text.split())
    if field == "location":
        return " ".join(text.split())
    if field in {"apply_url", "url"}:
        text = text.rstrip("/").lower()
        if "://" not in text:
            text = "https://" + text
        return text
    if field in {"email", "recruiter_email"}:
        return text
    return " ".join(text.split())


def compare_claims(before_claim, after_claim):
    before_value = normalise_value(before_claim.field, before_claim.value)
    after_value = normalise_value(after_claim.field, after_claim.value)

    if before_value is None or after_value is None:
        status = "unverified"
    elif before_value == after_value:
        status = "supported"
    else:
        status = "mismatch"

    return {
        "field": before_claim.field,
        "before_value": before_claim.value,
        "after_value": after_claim.value,
        "before_evidence_id": before_claim.evidence_id,
        "after_evidence_id": after_claim.evidence_id,
        "status": status,
        "reason": (
            "Values agree after normalisation."
            if status == "supported"
            else "Values differ across evidence."
            if status == "mismatch"
            else "A value is missing or not checked."
        ),
    }


def rank_next_verification(claim_comparisons, findings, claims=None):
    claims = claims or []
    mismatch_fields = {
        item["field"] for item in claim_comparisons if item["status"] == "mismatch"
    }
    payment_claim_exists = any(
        getattr(item, "field", None) in {"payment_request", "registration_fee"}
        for item in claims
    )
    if "payment_request" in mismatch_fields or "registration_fee" in mismatch_fields or payment_claim_exists:
        recommendation = {
            "priority": "pause_before_payment",
            "title": "Pause payment and verify the fee",
            "action": "Confirm the fee and recruiter authority through contact details found independently on the company's official website.",
            "reason": "A payment request or fee claim is unresolved.",
            "claim_fields": [
                "payment_request",
                "registration_fee",
                "application_fee",
                "processing_fee",
                "security_deposit",
            ],
        }
    elif mismatch_fields.intersection({
        "employer_name",
        "apply_url",
        "email",
        "email_domain",
        "recruiter_name",
        "recruiter_contact",
    }):
        recommendation = {
            "priority": "verify_identity",
            "title": "Verify the recruiter independently",
            "action": "Open the company's official website from your own search and compare the recruiter and apply domain.",
            "reason": "Employer or contact details differ across evidence.",
            "claim_fields": sorted(mismatch_fields.intersection({
                "employer_name",
                "apply_url",
                "email",
                "email_domain",
                "recruiter_name",
                "recruiter_contact",
            })),
        }
    elif findings:
        recommendation = {
            "priority": "review_finding",
            "title": "Review the strongest unresolved signal",
            "action": "Check the source evidence and confirm the exact claim before sharing personal or financial data.",
            "reason": "One or more case findings remain unresolved.",
            "claim_fields": sorted(mismatch_fields),
        }
    else:
        recommendation = {
            "priority": "baseline_check",
            "title": "Confirm the opportunity through an official channel",
            "action": "Find the company independently and verify the role, recruiter and application process.",
            "reason": "No mismatch is currently confirmed.",
            "claim_fields": [],
        }

    return recommendation
