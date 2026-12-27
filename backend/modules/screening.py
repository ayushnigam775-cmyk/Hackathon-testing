from modules.extraction import extract_claims
from modules.evaluation import evaluate_message, classify_risk
from modules.nlp import detect_language


def screen_job_message(message):

    # Step 1: Extract claims from job message
    claims = extract_claims(message)

    # Step 2: Calculate risk score
    score = evaluate_message(claims)

    # Step 3: Classify risk
    risk_level = classify_risk(score)

    return {
        "claims": claims,
        "risk_score": score,
        "risk_level": risk_level,
        "language": detect_language(message),
    }