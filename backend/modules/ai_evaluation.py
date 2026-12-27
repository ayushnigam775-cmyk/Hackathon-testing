from modules.evaluation_dataset import BENCHMARK_CASES, BENCHMARK_ID
from modules.extraction import extract_claims
from modules.nlp import detect_language


BOOLEAN_FIELDS = (
    "registration_fee",
    "application_fee",
    "processing_fee",
    "security_deposit",
    "urgent_hiring",
    "guaranteed_job",
)
VALUE_FIELDS = ("job_role", "salary_normalized")


def _classification_metrics(
    true_positive: int,
    false_positive: int,
    false_negative: int,
    true_negative: int,
) -> dict[str, float | int]:
    precision = (
        true_positive / (true_positive + false_positive)
        if true_positive + false_positive
        else 0.0
    )
    recall = (
        true_positive / (true_positive + false_negative)
        if true_positive + false_negative
        else 0.0
    )
    f1 = (
        2 * precision * recall / (precision + recall)
        if precision + recall
        else 0.0
    )
    total = true_positive + false_positive + false_negative + true_negative
    accuracy = (
        (true_positive + true_negative) / total
        if total
        else 0.0
    )
    return {
        "true_positive": true_positive,
        "false_positive": false_positive,
        "false_negative": false_negative,
        "true_negative": true_negative,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
        "accuracy": round(accuracy, 4),
    }


def evaluate_synthetic_benchmark() -> dict[str, object]:
    counts = {
        language: {"tp": 0, "fp": 0, "fn": 0, "tn": 0, "samples": 0}
        for language in ("en", "hi", "hinglish")
    }
    totals = {"tp": 0, "fp": 0, "fn": 0, "tn": 0}
    exact_values = 0
    value_checks = 0
    language_matches = 0

    for case in BENCHMARK_CASES:
        predicted = extract_claims(case["text"])
        language = case["language"]
        counts[language]["samples"] += 1
        if detect_language(case["text"])["language"] == language:
            language_matches += 1

        expected = case["expected"]
        for field in BOOLEAN_FIELDS:
            actual_value = bool(predicted[field])
            expected_value = bool(expected[field])
            if actual_value and expected_value:
                result = "tp"
            elif actual_value:
                result = "fp"
            elif expected_value:
                result = "fn"
            else:
                result = "tn"
            totals[result] += 1
            counts[language][result] += 1

        for field in VALUE_FIELDS:
            value_checks += 1
            if predicted[field] == expected[field]:
                exact_values += 1

    metrics = _classification_metrics(
        totals["tp"],
        totals["fp"],
        totals["fn"],
        totals["tn"],
    )
    by_language = {}
    for language, values in counts.items():
        by_language[language] = {
            **_classification_metrics(
                values["tp"],
                values["fp"],
                values["fn"],
                values["tn"],
            ),
            "samples": values["samples"],
        }

    return {
        "benchmark_id": BENCHMARK_ID,
        "benchmark_type": "small synthetic, hand-labeled regression set",
        "sample_count": len(BENCHMARK_CASES),
        "binary_claim_metrics": metrics,
        "value_exact_match_accuracy": round(
            exact_values / value_checks if value_checks else 0.0,
            4,
        ),
        "language_detection_accuracy": round(
            language_matches / len(BENCHMARK_CASES)
            if BENCHMARK_CASES
            else 0.0,
            4,
        ),
        "by_language": by_language,
        "limitations": (
            "This small synthetic benchmark is a regression signal, not a "
            "production accuracy estimate. It does not measure fraud detection "
            "or LLM hallucination rates."
        ),
    }
