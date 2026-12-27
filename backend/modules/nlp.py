import re
import unicodedata


_DEVANAGARI = re.compile(r"[\u0900-\u097f]")
_ROMAN_HINDI_TERMS = {
    "aap", "apply", "bhejo", "chahiye", "dena", "hai", "hazaar", "hiring",
    "jama", "ka", "ke", "ki", "karo", "karna", "liye", "mahina", "mahine",
    "mein", "naukri", "nahi", "paise", "rupaye", "salary", "shulk", "turant",
    "vetan",
}


def normalize_text(text: str) -> str:
    """Normalize analysis text without changing the stored source text."""
    normalized = unicodedata.normalize("NFKC", text)
    return "".join(
        str(unicodedata.digit(character))
        if character.isdecimal() and not character.isascii()
        else character
        for character in normalized
    )


def split_sentences(text: str) -> list[str]:
    return [
        sentence.strip()
        for sentence in re.split(r"(?<=[.!?।])\s+|\r?\n+", text)
        if sentence.strip()
    ]


def tokenize(text: str) -> list[str]:
    return re.findall(
        r"[\u0900-\u097f]+|[^\W_]+(?:['’][^\W_]+)?",
        normalize_text(text).casefold(),
    )


def detect_language(text: str) -> dict[str, str]:
    letters = [character for character in text if character.isalpha()]
    if not letters:
        return {"language": "unknown", "method": "script_and_lexicon_heuristic"}

    devanagari_count = sum(bool(_DEVANAGARI.fullmatch(character)) for character in letters)
    if devanagari_count / len(letters) >= 0.2:
        language = "hi"
    else:
        tokens = set(tokenize(text))
        roman_hindi_count = len(tokens.intersection(_ROMAN_HINDI_TERMS))
        language = "hinglish" if roman_hindi_count >= 2 else "en"

    return {
        "language": language,
        "method": "script_and_lexicon_heuristic",
    }
