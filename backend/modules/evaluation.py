
def evaluate_message(claims):
    risk_score = 0

    if claims["registration_fee"]:
        risk_score += 1

    if claims["application_fee"]:
        risk_score += 1

    if claims["processing_fee"]:
        risk_score += 1

    if claims["security_deposit"]:
        risk_score += 1

    if claims.get("urgent_hiring", False):
        risk_score += 1

    if claims.get("guaranteed_job", False):
        risk_score += 2

    return risk_score


def classify_risk(risk_score):

    if risk_score == 0:
        return "Low Risk Signal"

    elif risk_score <= 2:
        return "Needs Review"

    else:
        return "High Risk Signal"
