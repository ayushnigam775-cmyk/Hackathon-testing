import json
import math

from sqlalchemy.orm import Session

from database.model import Evidence, EvidenceChunk
from modules.nlp import normalize_text, tokenize


MAX_CHUNK_CHARACTERS = 900
CHUNK_OVERLAP_CHARACTERS = 120
MAX_CASE_CHUNKS = 256
_STOPWORDS = {
    "a", "an", "and", "are", "for", "is", "it", "of", "or", "the", "to",
    "was", "what", "when", "where", "which", "who", "why", "with",
    "का", "की", "के", "को", "में", "और", "है", "था", "क्या", "कौन",
}


class RAGLimitError(ValueError):
    pass


def _split_source_text(text: str) -> list[str]:
    chunks = []
    start = 0
    while start < len(text):
        hard_end = min(start + MAX_CHUNK_CHARACTERS, len(text))
        end = hard_end
        if hard_end < len(text):
            split_at = max(
                text.rfind("\n", start + MAX_CHUNK_CHARACTERS // 2, hard_end),
                text.rfind(" ", start + MAX_CHUNK_CHARACTERS // 2, hard_end),
            )
            if split_at > start:
                end = split_at + 1
        chunk = text[start:end]
        if chunk.strip():
            chunks.append(chunk)
        if end >= len(text):
            break
        start = max(start + 1, end - CHUNK_OVERLAP_CHARACTERS)
    return chunks


def ensure_case_index(db: Session, case_id: int) -> list[EvidenceChunk]:
    evidence = db.query(Evidence).filter(
        Evidence.case_id == case_id,
        Evidence.raw_text.is_not(None),
        Evidence.raw_text != "",
    ).order_by(Evidence.id.asc()).all()

    new_chunks = []
    for item in evidence:
        existing_count = db.query(EvidenceChunk.id).filter(
            EvidenceChunk.case_id == case_id,
            EvidenceChunk.evidence_id == item.id,
        ).count()
        if existing_count:
            continue
        for index, chunk_text in enumerate(_split_source_text(item.raw_text or "")):
            new_chunks.append(EvidenceChunk(
                case_id=case_id,
                evidence_id=item.id,
                chunk_index=index,
                source_label=item.source_label,
                text=chunk_text,
                normalized_text=normalize_text(chunk_text),
            ))

    current_count = db.query(EvidenceChunk.id).filter(
        EvidenceChunk.case_id == case_id,
    ).count()
    if current_count + len(new_chunks) > MAX_CASE_CHUNKS:
        raise RAGLimitError(
            f"Case retrieval is limited to {MAX_CASE_CHUNKS} text chunks."
        )

    if new_chunks:
        db.add_all(new_chunks)
        db.flush()

    return db.query(EvidenceChunk).filter(
        EvidenceChunk.case_id == case_id,
    ).order_by(EvidenceChunk.evidence_id.asc(), EvidenceChunk.chunk_index.asc()).all()


def pending_embeddings(chunks: list[EvidenceChunk]) -> list[EvidenceChunk]:
    return [chunk for chunk in chunks if not chunk.embedding]


def store_embeddings(
    chunks: list[EvidenceChunk],
    vectors: list[list[float]],
) -> None:
    if len(chunks) != len(vectors):
        raise ValueError("Embedding count must match the indexed chunk count.")
    for chunk, vector in zip(chunks, vectors):
        chunk.embedding = json.dumps(vector, separators=(",", ":"))


def _query_terms(text: str) -> set[str]:
    return {
        token
        for token in tokenize(text)
        if len(token) > 1 and token not in _STOPWORDS
    }


def _cosine_similarity(left: list[float], right: list[float]) -> float | None:
    if len(left) != len(right) or not left:
        return None
    dot_product = sum(a * b for a, b in zip(left, right))
    left_norm = math.sqrt(sum(value * value for value in left))
    right_norm = math.sqrt(sum(value * value for value in right))
    if not left_norm or not right_norm:
        return None
    return dot_product / (left_norm * right_norm)


def retrieve_case_chunks(
    db: Session,
    case_id: int,
    question: str,
    query_embedding: list[float] | None = None,
    limit: int = 5,
) -> list[dict[str, object]]:
    query_terms = _query_terms(question)
    chunks = db.query(EvidenceChunk).filter(
        EvidenceChunk.case_id == case_id,
    ).all()
    ranked = []
    for chunk in chunks:
        source_terms = _query_terms(chunk.normalized_text)
        lexical_score = (
            len(query_terms.intersection(source_terms)) / len(query_terms)
            if query_terms
            else 0.0
        )
        semantic_score = None
        if query_embedding is not None and chunk.embedding:
            stored_embedding = json.loads(chunk.embedding)
            semantic_score = _cosine_similarity(query_embedding, stored_embedding)

        if lexical_score == 0 and (
            semantic_score is None or semantic_score < 0.35
        ):
            continue

        combined_score = lexical_score
        if semantic_score is not None:
            combined_score = 0.55 * lexical_score + 0.45 * max(semantic_score, 0.0)
        ranked.append({
            "evidence_id": chunk.evidence_id,
            "source_label": chunk.source_label,
            "quote": chunk.text,
            "score": round(combined_score, 4),
        })

    ranked.sort(key=lambda item: item["score"], reverse=True)
    return ranked[:limit]
