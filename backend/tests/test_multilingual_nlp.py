from modules.extraction import extract_claims
from modules.ai_evaluation import evaluate_synthetic_benchmark
from modules.nlp import detect_language, normalize_text, split_sentences, tokenize
from modules.screening import screen_job_message


def test_language_detection_handles_devanagari_and_roman_hindi():
    assert detect_language("तुरंत नौकरी के लिए आवेदन करें")["language"] == "hi"
    assert detect_language("Naukri ke liye jaldi apply karo")["language"] == "hinglish"
    assert detect_language("Immediate hiring for a software engineer")["language"] == "en"


def test_analysis_normalization_keeps_unicode_source_available():
    source = "वेतन ₹५०,००० प्रति माह"
    assert normalize_text(source) == "वेतन ₹50,000 प्रति माह"
    assert extract_claims(source)["salary_normalized"] == 50000


def test_multilingual_screening_and_text_helpers():
    result = screen_job_message("पक्की नौकरी की गारंटी, तुरंत जॉइनिंग")
    assert result["language"]["language"] == "hi"
    assert result["claims"]["guaranteed_job"] is True
    assert result["claims"]["urgent_hiring"] is True
    assert split_sentences("पहला वाक्य। दूसरा वाक्य") == ["पहला वाक्य।", "दूसरा वाक्य"]
    assert tokenize("Naukri के लिए") == ["naukri", "के", "लिए"]


def test_curated_multilingual_benchmark_meets_language_detection_threshold():
    result = evaluate_synthetic_benchmark()
    assert result["sample_count"] >= 6
    assert result["language_detection_accuracy"] >= 0.95
