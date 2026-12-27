from modules.screening import screen_job_message
import hashlib
import json
import logging
import os
import re
import time
from fastapi.responses import FileResponse
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.pagesizes import A4
from xml.sax.saxutils import escape
from uuid import uuid4
from fastapi import UploadFile, File, HTTPException
from modules.intake import read_whatsapp_txt
from services.evidence_storage import (
    save_evidence_file,
    calculate_sha256,
    verify_file_integrity
)
from fastapi import UploadFile, File, Form
from pathlib import Path
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey

from database.model import Evidence
import httpx
from pydantic import BaseModel, Field, ValidationError
from google.genai.errors import APIError
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session

from database.db import Base, engine, get_db
from database import model as models
from services.file_vaildation import MAX_FILE_SIZE, validate_file
from fastapi.middleware.cors import CORSMiddleware
from modules.claim_drift import compare_claims, rank_next_verification
from modules.ai_evaluation import evaluate_synthetic_benchmark
from modules.case_rag import (
    MAX_CASE_CHUNKS,
    RAGLimitError,
    ensure_case_index,
    pending_embeddings,
    retrieve_case_chunks,
    store_embeddings,
)
from modules.gemini_extraction import (
    GeminiResponseError,
    extract_gemini_claims,
    keep_verifiable_quotes,
)
from modules.gemini_provider import GeminiProvider, provider_status
app = FastAPI(
    title="JobShield AI",
    description="Recruitment Evidence Intelligence System",
    version="1.0.0"
)
logger = logging.getLogger(__name__)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_origin_regex=r"^https?://(?:localhost|127\.0\.0\.1):\d+$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
class CaseCreate(BaseModel):
    title: str
    description: str


class CaseUpdate(BaseModel):
    title: str
    description: str


Base.metadata.create_all(bind=engine)

class ClaimDraft(BaseModel):
    field: str
    value: str
    raw_quote: str
    extraction_method: str = "AI"
    confidence: str = "medium"


class ExtractClaimsRequest(BaseModel):
    evidence_id: int
    claims: list[ClaimDraft]


class TextEvidenceRequest(BaseModel):
    source_type: str = "text"
    source_label: str = "Pasted evidence"
    raw_text: str


class ClaimReviewRequest(BaseModel):
    status: str
    corrected_value: str | None = None


class FeedbackRequest(BaseModel):
    claim_id: str
    corrected_value: str | None = None
    comment: str | None = None


class GeminiConsentRequest(BaseModel):
    confirm_cloud_processing: bool


class AssistantIndexRequest(BaseModel):
    confirm_cloud_processing: bool = False


class AssistantChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    confirm_cloud_processing: bool = False


@app.get("/cases/{case_id}/report")
def generate_case_report(
    case_id: int,
    db: Session = Depends(get_db)
):
    case = db.query(models.Case).filter(
        models.Case.id == case_id
    ).first()

    if not case:
        raise HTTPException(
            status_code=404,
            detail="Case not found"
        )

    evidence_list = db.query(models.Evidence).filter(
        models.Evidence.case_id == case_id
    ).order_by(models.Evidence.captured_at.asc()).all()
    evidence_by_id = {str(item.id): item for item in evidence_list}

    os.makedirs("reports", exist_ok=True)

    report_path = os.path.abspath(
        f"reports/jobshield_report_{case_id}.pdf"
    )

    styles = getSampleStyleSheet()

    pdf = SimpleDocTemplate(
        report_path,
        pagesize=A4,
        leftMargin=30,
        rightMargin=30
    )

    content = []

    content.append(
        Paragraph("JobShield AI - Evidence Passport: source and integrity summary", styles["Title"])
    )

    content.append(Spacer(1, 20))

    content.append(
        Paragraph(f"Case ID: {case.id}", styles["Normal"])
    )

    content.append(
        Paragraph(f"Title: {escape(case.title or '')}", styles["Normal"])
    )

    content.append(
        Paragraph(
            f"Description: {escape(case.description or '')}",
            styles["Normal"]
        )
    )

    content.append(Spacer(1, 20))

    content.append(
        Paragraph("Evidence Records", styles["Heading2"])
    )

    table_data = [
        ["ID", "Source Type", "Source Label", "Captured", "SHA-256"]
    ]

    for item in evidence_list:
        table_data.append([
            str(item.id),
            item.source_type or "",
            item.source_label or "",
            str(item.captured_at or "Not recorded"),
            item.sha256 or "Not available"
        ])

    table = Table(
        table_data,
        colWidths=[30, 65, 105, 105, 190]
    )

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.darkblue),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("FONTSIZE", (0, 0), (-1, -1), 7),
        ("WORDWRAP", (0, 0), (-1, -1), True),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
    ]))

    content.append(table)

    content.append(Spacer(1, 20))

    claim_list = db.query(models.Claim).filter(
        models.Claim.case_id == str(case_id)
    ).all()
    content.append(Paragraph("Proof-of-Claim Ledger", styles["Heading2"]))
    if claim_list:
        claim_table_data = [[
            "Field", "Value", "Status", "Source", "Method", "Confidence", "Source quote"
        ]]
        for claim in claim_list:
            evidence = evidence_by_id.get(str(claim.evidence_id))
            source_reference = f"E-{claim.evidence_id}" if claim.evidence_id else "Unknown"
            if evidence:
                source_reference = (
                    f"{source_reference} · {evidence.source_label or 'Source'} · "
                    f"{evidence.captured_at or 'Timestamp not recorded'}"
                )
            claim_table_data.append([
                escape(claim.field or ""),
                escape(claim.value or ""),
                escape(claim.status or ""),
                escape(source_reference),
                escape(claim.extraction_method or ""),
                escape(claim.confidence or "Unknown"),
                escape(claim.raw_quote or "No exact quote identified")
            ])
        claim_table = Table(
            claim_table_data,
            colWidths=[55, 65, 50, 105, 65, 48, 145]
        )
        claim_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.darkblue),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("FONTSIZE", (0, 0), (-1, -1), 7),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("WORDWRAP", (0, 0), (-1, -1), True),
        ]))
        content.append(claim_table)
    else:
        content.append(Paragraph(
            "No reviewed claims have been recorded.",
            styles["Normal"]
        ))

    finding_list = db.query(models.Finding).filter(
        models.Finding.case_id == str(case_id)
    ).all()
    content.append(Spacer(1, 12))
    content.append(Paragraph("Open Findings", styles["Heading2"]))
    if finding_list:
        for finding in finding_list:
            content.append(Paragraph(
                escape(f"{finding.finding_type}: {finding.description}"),
                styles["Normal"]
            ))
    else:
        content.append(Paragraph(
            "No mismatch finding has been confirmed.",
            styles["Normal"]
        ))

    comparisons = db.query(models.ClaimComparison).filter(
        models.ClaimComparison.case_id == str(case_id)
    ).all()
    content.append(Spacer(1, 12))
    content.append(Paragraph("Claim Drift comparisons", styles["Heading2"]))
    if comparisons:
        comparison_data = [["Field", "Before", "After", "Status", "Evidence"]]
        for item in comparisons:
            evidence_refs = " → ".join(
                f"E-{evidence_id}"
                for evidence_id in (
                    item.before_evidence_id,
                    item.after_evidence_id
                )
                if evidence_id
            ) or "Not checked"
            comparison_data.append([
                escape(item.field or ""),
                escape(item.before_value or "Unknown"),
                escape(item.after_value or "Unknown"),
                escape(item.status or "not_checked"),
                escape(evidence_refs)
            ])
        comparison_table = Table(
            comparison_data,
            colWidths=[75, 115, 115, 70, 120]
        )
        comparison_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.darkblue),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("FONTSIZE", (0, 0), (-1, -1), 7),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("WORDWRAP", (0, 0), (-1, -1), True),
        ]))
        content.append(comparison_table)
    else:
        content.append(Paragraph(
            "Comparison has not run. Unchecked fields are not verified.",
            styles["Normal"]
        ))

    audit_events = db.query(models.AuditEvent).filter(
        models.AuditEvent.case_id == str(case_id)
    ).order_by(models.AuditEvent.created_at.asc()).all()
    content.append(Spacer(1, 12))
    content.append(Paragraph("Review history", styles["Heading2"]))
    if audit_events:
        for event in audit_events:
            content.append(Paragraph(
                escape(f"{event.created_at} — {event.event_type}: {event.details}"),
                styles["Normal"]
            ))
            content.append(Spacer(1, 4))
    else:
        content.append(Paragraph(
            "No claim review events have been recorded.",
            styles["Normal"]
        ))

    recommendation = rank_next_verification(
        [
            {"field": item.field, "status": item.status}
            for item in comparisons
        ],
        finding_list,
        claim_list
    )
    content.append(Spacer(1, 12))
    content.append(Paragraph("Next safe verification step", styles["Heading2"]))
    content.append(Paragraph(escape(recommendation["title"]), styles["Heading3"]))
    content.append(Paragraph(escape(recommendation["action"]), styles["Normal"]))

    content.append(Spacer(1, 12))
    content.append(Paragraph(
        "A mismatch is a reason to verify, not proof of fraud. A hash supports integrity checking; it does not prove that the content is true, who authored it, or court admissibility. Unavailable checks remain not checked.",
        styles["Italic"]
    ))
    content.append(Paragraph(
        "Technical limitations: automated text extraction is rule-based unless an explicitly consented AI extraction is configured. OCR, external recruiter/domain verification, and checks not recorded in this case were not performed.",
        styles["Normal"]
    ))

    content.append(
        Paragraph(
            f"Total Evidence Records: {len(evidence_list)}",
            styles["Heading3"]
        )
    )

    pdf.build(content)

    return FileResponse(
        path=report_path,
        media_type="application/pdf",
        filename=f"JobShield_Evidence_Passport_{case_id}.pdf"
    )


@app.get("/")
def home():
    return {
        "project": "JobShield AI",
        "message": "Backend is running successfully!",
        "status": "Active"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "JobShield AI Backend"
    }


@app.get("/ai/status")
def get_ai_status():
    return provider_status()


@app.get("/knowledge/status")
def get_knowledge_status():
    return {
        "status": "unseeded",
        "verified_reference_count": 0,
        "domains": [],
        "message": (
            "No external reference sources are seeded. The case assistant uses "
            "only evidence indexed in the selected case."
        ),
    }


@app.get("/evaluation/metrics")
def get_evaluation_metrics(db: Session = Depends(get_db)):
    evidence_items = db.query(models.Evidence).all()
    evidence_by_id = {str(item.id): item for item in evidence_items}
    claims = db.query(models.Claim).all()
    gemini_claims = [
        claim for claim in claims
        if claim.extraction_method == "gemini_structured"
    ]
    exact_gemini_quotes = sum(
        1
        for claim in gemini_claims
        if (
            evidence_by_id.get(str(claim.evidence_id))
            and claim.raw_quote
            and evidence_by_id[str(claim.evidence_id)].raw_text
            and claim.raw_quote in evidence_by_id[str(claim.evidence_id)].raw_text
        )
    )

    assistant_messages = db.query(models.AssistantMessage).filter(
        models.AssistantMessage.role == "assistant",
    ).all()
    citations = [
        citation
        for message in assistant_messages
        for citation in (json.loads(message.citations_json or "[]"))
    ]
    exact_citations = sum(
        1
        for citation in citations
        if (
            evidence_by_id.get(str(citation.get("evidence_id")))
            and citation.get("quote")
            and evidence_by_id[str(citation["evidence_id"])].raw_text
            and citation["quote"] in evidence_by_id[
                str(citation["evidence_id"])
            ].raw_text
        )
    )
    reported_tokens = [
        message.token_count
        for message in assistant_messages
        if message.token_count is not None
    ]
    latencies = [
        message.latency_ms
        for message in assistant_messages
        if message.latency_ms is not None
    ]
    comparison_count = db.query(models.ClaimComparison.id).count()
    question_count = db.query(models.AssistantMessage.id).filter(
        models.AssistantMessage.role == "user",
    ).count()
    retrieval_only_count = db.query(models.AssistantMessage.id).filter(
        models.AssistantMessage.role == "assistant",
        models.AssistantMessage.mode.in_([
            "retrieval_only",
            "no_relevant_evidence",
            "citation_rejected_fallback",
        ]),
    ).count()

    return {
        "benchmark": evaluate_synthetic_benchmark(),
        "runtime": {
            "case_count": db.query(models.Case.id).count(),
            "evidence_count": len(evidence_items),
            "claim_count": len(claims),
            "gemini_claim_count": len(gemini_claims),
            "gemini_exact_quote_rate": (
                round(exact_gemini_quotes / len(gemini_claims), 4)
                if gemini_claims
                else None
            ),
            "comparison_count": comparison_count,
            "assistant_question_count": question_count,
            "assistant_answer_count": len(assistant_messages),
            "citation_count": len(citations),
            "exact_citation_rate": (
                round(exact_citations / len(citations), 4)
                if citations
                else None
            ),
            "retrieval_only_answer_count": retrieval_only_count,
            "reported_assistant_tokens": sum(reported_tokens) if reported_tokens else None,
            "assistant_token_report_count": len(reported_tokens),
            "average_answer_latency_ms": (
                round(sum(latencies) / len(latencies), 2)
                if latencies
                else None
            ),
            "hallucination_rate": None,
            "hallucination_metric_note": (
                "Not measured: this workspace has no adjudicated answer benchmark. "
                "Exact source citations are measurable but do not prove every answer "
                "statement is supported."
            ),
        },
        "reference_knowledge": get_knowledge_status(),
        "provider": provider_status(),
    }


def _assistant_message_payload(message):
    return {
        "id": message.id,
        "role": message.role,
        "content": message.content,
        "mode": message.mode,
        "citations": json.loads(message.citations_json or "[]"),
        "token_count": message.token_count,
        "latency_ms": message.latency_ms,
        "created_at": message.created_at,
    }


def _retrieval_only_answer(hits):
    lines = [
        "This is a retrieval-only response, not an independent verification. "
        "Relevant case evidence:",
    ]
    for hit in hits:
        lines.append(
            f"\nE-{hit['evidence_id']} · {hit['source_label']}\n"
            f"“{hit['quote']}”"
        )
    return "\n".join(lines)


@app.post("/cases/{case_id}/assistant/index")
def index_case_evidence(
    case_id: int,
    request: AssistantIndexRequest,
    db: Session = Depends(get_db),
):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    api_key = os.getenv("GEMINI_API_KEY")
    if request.confirm_cloud_processing and not api_key:
        raise HTTPException(
            status_code=503,
            detail="Gemini is not configured; local lexical indexing is available.",
        )

    try:
        chunks = ensure_case_index(db, case_id)
    except RAGLimitError as error:
        db.rollback()
        raise HTTPException(status_code=413, detail=str(error)) from error

    generated_embeddings = 0
    token_counts = []
    if request.confirm_cloud_processing and chunks:
        chunks_to_embed = pending_embeddings(chunks)
        if chunks_to_embed:
            try:
                with GeminiProvider(api_key or "") as provider:
                    all_vectors = []
                    for start in range(0, len(chunks_to_embed), 32):
                        batch = chunks_to_embed[start:start + 32]
                        vectors, token_count = provider.embed_texts(
                            [chunk.text for chunk in batch],
                            task_type="RETRIEVAL_DOCUMENT",
                        )
                        all_vectors.extend(vectors)
                        if token_count is not None:
                            token_counts.append(token_count)
                store_embeddings(chunks_to_embed, all_vectors)
                generated_embeddings = len(all_vectors)
            except (
                APIError,
                GeminiResponseError,
                httpx.TransportError,
                TimeoutError,
                ValueError,
            ) as error:
                db.rollback()
                logger.warning("Assistant indexing failed: %s", type(error).__name__)
                raise HTTPException(
                    status_code=502,
                    detail="Gemini indexing failed; no new embeddings were saved.",
                ) from error

    db.add(models.AuditEvent(
        case_id=str(case_id),
        event_type="assistant_evidence_indexed",
        details=(
            f"Indexed {len(chunks)} readable evidence chunks using "
            f"{'consented Gemini embeddings' if request.confirm_cloud_processing else 'local lexical retrieval'}."
        ),
    ))
    db.commit()
    return {
        "case_id": case_id,
        "chunks_indexed": len(chunks),
        "embeddings_created": generated_embeddings,
        "method": (
            "gemini_embeddings"
            if request.confirm_cloud_processing
            else "local_lexical"
        ),
        "reported_model_tokens": sum(token_counts) if token_counts else None,
        "limit": MAX_CASE_CHUNKS,
        "message": (
            "No readable evidence text is available to index."
            if not chunks
            else "Case evidence index is ready."
        ),
    }


@app.get("/cases/{case_id}/assistant/history")
def get_case_assistant_history(
    case_id: int,
    db: Session = Depends(get_db),
):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    messages = db.query(models.AssistantMessage).filter(
        models.AssistantMessage.case_id == case_id,
    ).order_by(models.AssistantMessage.id.desc()).limit(100).all()
    messages.reverse()
    return {
        "case_id": case_id,
        "messages": [_assistant_message_payload(message) for message in messages],
    }


@app.post("/cases/{case_id}/assistant/chat")
def ask_case_assistant(
    case_id: int,
    request: AssistantChatRequest,
    db: Session = Depends(get_db),
):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    question = request.question.strip()
    if not question:
        raise HTTPException(status_code=422, detail="Question cannot be empty")

    api_key = os.getenv("GEMINI_API_KEY")
    if request.confirm_cloud_processing and not api_key:
        raise HTTPException(
            status_code=503,
            detail="Gemini is not configured; unshared local retrieval remains available.",
        )

    started_at = time.perf_counter()
    try:
        chunks = ensure_case_index(db, case_id)
    except RAGLimitError as error:
        db.rollback()
        raise HTTPException(status_code=413, detail=str(error)) from error

    query_embedding = None
    reported_tokens = []
    hits = []
    mode = "no_relevant_evidence"
    if chunks and request.confirm_cloud_processing:
        try:
            with GeminiProvider(api_key or "") as provider:
                chunks_to_embed = pending_embeddings(chunks)
                if chunks_to_embed:
                    all_vectors = []
                    for start in range(0, len(chunks_to_embed), 32):
                        batch = chunks_to_embed[start:start + 32]
                        document_vectors, document_tokens = provider.embed_texts(
                            [chunk.text for chunk in batch],
                            task_type="RETRIEVAL_DOCUMENT",
                        )
                        all_vectors.extend(document_vectors)
                        if document_tokens is not None:
                            reported_tokens.append(document_tokens)
                    store_embeddings(chunks_to_embed, all_vectors)
                query_vectors, query_tokens = provider.embed_texts(
                    [question],
                    task_type="RETRIEVAL_QUERY",
                )
                query_embedding = query_vectors[0]
                if query_tokens is not None:
                    reported_tokens.append(query_tokens)
                hits = retrieve_case_chunks(
                    db,
                    case_id,
                    question,
                    query_embedding=query_embedding,
                )
                if hits:
                    passages = [
                        {
                            "evidence_id": hit["evidence_id"],
                            "source_label": hit["source_label"],
                            "text": hit["quote"],
                        }
                        for hit in hits
                    ]
                    generated, answer_tokens = provider.generate_grounded_answer(
                        question=question,
                        passages=passages,
                    )
                    if answer_tokens is not None:
                        reported_tokens.append(answer_tokens)
                    answer = generated.answer
                    citations = []
                    for proposed in generated.citations:
                        for hit in hits:
                            if (
                                proposed.evidence_id == hit["evidence_id"]
                                and proposed.quote in hit["quote"]
                            ):
                                citation = {
                                    "evidence_id": proposed.evidence_id,
                                    "source_label": hit["source_label"],
                                    "quote": proposed.quote,
                                }
                                if citation not in citations:
                                    citations.append(citation)
                                break
                    if citations:
                        mode = "gemini_grounded"
                    else:
                        answer = _retrieval_only_answer(hits)
                        citations = [
                            {
                                "evidence_id": hit["evidence_id"],
                                "source_label": hit["source_label"],
                                "quote": hit["quote"],
                            }
                            for hit in hits
                        ]
                        mode = "citation_rejected_fallback"
                else:
                    answer = (
                        "No relevant passage was retrieved from readable evidence "
                        "in this case. This is not an external verification."
                    )
                    citations = []
        except (
            APIError,
            GeminiResponseError,
            ValidationError,
            httpx.TransportError,
            TimeoutError,
            ValueError,
        ) as error:
            db.rollback()
            logger.warning("Case assistant request failed: %s", type(error).__name__)
            raise HTTPException(
                status_code=502,
                detail="Gemini assistant request failed; no model answer was saved.",
            ) from error
    else:
        hits = retrieve_case_chunks(db, case_id, question)
        if hits:
            answer = _retrieval_only_answer(hits)
            citations = [
                {
                    "evidence_id": hit["evidence_id"],
                    "source_label": hit["source_label"],
                    "quote": hit["quote"],
                }
                for hit in hits
            ]
            mode = "retrieval_only"
        else:
            answer = (
                "No relevant passage was retrieved from readable evidence "
                "in this case. Add readable evidence or rephrase the question."
            )
            citations = []

    latency_ms = round((time.perf_counter() - started_at) * 1000)
    token_count = sum(reported_tokens) if reported_tokens else None
    user_message = models.AssistantMessage(
        case_id=case_id,
        role="user",
        content=question,
    )
    assistant_message = models.AssistantMessage(
        case_id=case_id,
        role="assistant",
        content=answer,
        mode=mode,
        citations_json=json.dumps(citations, ensure_ascii=False),
        token_count=token_count,
        latency_ms=latency_ms,
    )
    db.add_all([user_message, assistant_message])
    db.add(models.AuditEvent(
        case_id=str(case_id),
        event_type="case_assistant_answered",
        details=(
            f"Assistant used {mode}; retrieved {len(hits)} passage(s) from "
            f"evidence IDs {sorted({hit['evidence_id'] for hit in hits})}."
        ),
    ))
    db.commit()
    db.refresh(user_message)
    db.refresh(assistant_message)
    return {
        "case_id": case_id,
        "answer": answer,
        "mode": mode,
        "citations": citations,
        "retrieved_count": len(hits),
        "latency_ms": latency_ms,
        "reported_model_tokens": token_count,
        "user_message": _assistant_message_payload(user_message),
        "assistant_message": _assistant_message_payload(assistant_message),
    }


@app.post("/cases")
def create_case(
    case_data: CaseCreate,
    db: Session = Depends(get_db)
):
    new_case = models.Case(
        title=case_data.title,
        description=case_data.description
    )

    db.add(new_case)
    db.commit()
    db.refresh(new_case)

    return {
        "message": "Case created successfully",
        "case_id": new_case.id,
        "title": new_case.title,
        "description": new_case.description
    }


@app.get("/cases")
def get_cases(db: Session = Depends(get_db)):
    cases = db.query(models.Case).all()
    return cases


@app.get("/cases/{case_id}")
def get_case(case_id: int, db: Session = Depends(get_db)):
    case = db.query(models.Case).filter(
        models.Case.id == case_id
    ).first()

    if not case:
        raise HTTPException(
            status_code=404,
            detail="Case not found"
        )
    
    return case


@app.put("/cases/{case_id}")
def update_case(
    case_id: int,
    case_data: CaseUpdate,
    db: Session = Depends(get_db),
):
    case = db.query(models.Case).filter(
        models.Case.id == case_id
    ).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    case.title = case_data.title
    case.description = case_data.description
    db.add(models.AuditEvent(
        case_id=str(case_id),
        event_type="case_metadata_updated",
        details="Case title and description were updated.",
    ))
    db.commit()
    db.refresh(case)
    return {
        "case_id": case.id,
        "title": case.title,
        "description": case.description,
        "created_at": case.created_at,
    }


@app.post("/cases/{case_id}/evidence")
async def upload_evidence(
    case_id: int,
    source_type: str = Form(...),
    source_label: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    case = db.query(models.Case).filter(
        models.Case.id == case_id
    ).first()

    if not case:
        raise HTTPException(
            status_code=404,
            detail="Case not found"
        )

    file_bytes = await file.read(MAX_FILE_SIZE + 1)

    is_valid, message = validate_file(
        file.filename,
        len(file_bytes)
    )

    if not is_valid:
        raise HTTPException(
            status_code=400,
            detail=message
        )

    file_hash = calculate_sha256(file_bytes)

    file_path = save_evidence_file(
        file_bytes,
        file.filename
    )

    evidence = Evidence(
        case_id=case_id,
        source_type=source_type,
        source_label=source_label,
        raw_text=(
            file_bytes.decode("utf-8", errors="replace")
            if file.filename.lower().endswith(".txt")
            else None
        ),
        sha256=file_hash,
        file_path=file_path
    )

    try:
        db.add(evidence)
        db.commit()
        db.refresh(evidence)

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Evidence database save failed"
        )

    return {
        "message": "Evidence uploaded successfully",
        "evidence_id": evidence.id,
        "case_id": evidence.case_id,
        "file_path": evidence.file_path,
        "sha256": evidence.sha256
    }


@app.post("/cases/{case_id}/evidence/text")
def add_text_evidence(
    case_id: int,
    request: TextEvidenceRequest,
    db: Session = Depends(get_db)
):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")
    if not request.raw_text.strip():
        raise HTTPException(status_code=422, detail="Evidence text cannot be empty")

    raw_bytes = request.raw_text.encode("utf-8")
    evidence_path = save_evidence_file(raw_bytes, "evidence.txt")
    evidence = models.Evidence(
        case_id=case_id,
        file_path=evidence_path,
        source_type=request.source_type,
        source_label=request.source_label,
        raw_text=request.raw_text,
        sha256=calculate_sha256(raw_bytes)
    )
    db.add(evidence)
    db.commit()
    db.refresh(evidence)

    return {
        "message": "Text evidence added successfully",
        "evidence_id": evidence.id,
        "case_id": evidence.case_id,
        "source_type": evidence.source_type,
        "source_label": evidence.source_label,
        "sha256": evidence.sha256
    }

@app.get("/cases/{case_id}/timeline")
def get_case_timeline(
    case_id: int,
    db: Session = Depends(get_db)
):
    case = db.query(models.Case).filter(
        models.Case.id == case_id
    ).first()

    if not case:
        raise HTTPException(
            status_code=404,
            detail="Case not found"
        )

    evidence_list = db.query(Evidence).filter(
        Evidence.case_id == case_id
    ).order_by(Evidence.captured_at.asc()).all()

    return {
        "case_id": case_id,
        "total_evidence": len(evidence_list),
        "timeline": [
            {
                "evidence_id": item.id,
                "source_type": item.source_type,
                "source_label": item.source_label,
                "captured_at": item.captured_at,
                "sha256": item.sha256,
                "text_available": item.raw_text is not None
            }
            for item in evidence_list
        ]
    }


@app.get("/cases/{case_id}/evidence/{evidence_id}")
def get_case_evidence(
    case_id: int,
    evidence_id: int,
    db: Session = Depends(get_db)
):
    evidence = db.query(models.Evidence).filter(
        models.Evidence.id == evidence_id,
        models.Evidence.case_id == case_id
    ).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")

    return {
        "evidence_id": evidence.id,
        "source_type": evidence.source_type,
        "source_label": evidence.source_label,
        "captured_at": evidence.captured_at,
        "sha256": evidence.sha256,
        "raw_text": evidence.raw_text,
        "text_available": evidence.raw_text is not None
    }


@app.get("/cases/{case_id}/evidence/{evidence_id}/verify")
def verify_evidence(
    case_id: int,
    evidence_id: int,
    db: Session = Depends(get_db)
):
    evidence = db.query(models.Evidence).filter(
        models.Evidence.id == evidence_id,
        models.Evidence.case_id == case_id
    ).first()

    if not evidence:
        raise HTTPException(
            status_code=404,
            detail="Evidence not found"
        )

    if not evidence.file_path:
        raise HTTPException(
            status_code=404,
            detail="Original file path not found"
        )

    if not os.path.exists(evidence.file_path):
        raise HTTPException(
            status_code=404,
            detail="Original evidence file missing"
        )

    with open(evidence.file_path, "rb") as file:
        file_bytes = file.read()

    current_hash = calculate_sha256(file_bytes)

    verified = current_hash == evidence.sha256

    return {
        "evidence_id": evidence.id,
        "integrity_verified": verified,
        "stored_hash": evidence.sha256,
        "current_hash": current_hash,
        "message": (
            "Evidence integrity verified"
            if verified 
            else "Evidence file has changed"
        )
    }
@app.post("/cases/{case_id}/extract")
def extract_claims(
    case_id: int,
    request: ExtractClaimsRequest,
    db: Session = Depends(get_db)
):
    case = db.query(models.Case).filter(
        models.Case.id == case_id
    ).first()

    if not case:
        raise HTTPException(
            status_code=404,
            detail="Case not found"
        )

    evidence = db.query(models.Evidence).filter(
        models.Evidence.id == request.evidence_id,
        models.Evidence.case_id == case_id
    ).first()

    if not evidence:
        raise HTTPException(
            status_code=404,
            detail="Evidence not found for this case"
        )

    saved_claims = []

    try:
        for item in request.claims:
            claim = models.Claim(
                claim_id=str(uuid4()),
                case_id=str(case_id),
                evidence_id=str(request.evidence_id),
                field=item.field,
                value=item.value,
                raw_quote=item.raw_quote,
                extraction_method=item.extraction_method,
                confidence=item.confidence,
                status="draft"
            )

            db.add(claim)
            db.flush()

            saved_claims.append({
                "claim_id": claim.claim_id,
                "field": claim.field,
                "value": claim.value,
                "status": claim.status
            })

        db.commit()

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Claim saving failed"
        ) 

    return {
        "message": "Claim drafts saved successfully",
        "case_id": case_id,
        "evidence_id": request.evidence_id,
        "total_claims": len(saved_claims),
        "claims": saved_claims
    }


@app.post("/cases/{case_id}/evidence/{evidence_id}/extract")
def auto_extract_evidence(
    case_id: int,
    evidence_id: int,
    db: Session = Depends(get_db)
):
    evidence = db.query(models.Evidence).filter(
        models.Evidence.id == evidence_id,
        models.Evidence.case_id == case_id
    ).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")

    raw_text = evidence.raw_text
    if not raw_text and evidence.file_path and evidence.file_path.lower().endswith(".txt"):
        try:
            raw_text = Path(evidence.file_path).read_text(encoding="utf-8", errors="replace")
        except OSError:
            raw_text = ""
    if not raw_text:
        raise HTTPException(status_code=422, detail="Automatic text extraction is unavailable for this evidence")

    extracted = screen_job_message(raw_text)["claims"]
    recruiter_name_match = re.search(
        r"\b(?:recruiter|contact person|hr contact)[ \t]+name[ \t]*[:\-][ \t]*"
        r"([A-Z][A-Za-z.'-]*(?:[ \t]+[A-Z][A-Za-z.'-]*){0,2})",
        raw_text,
        re.IGNORECASE,
    )
    recruiter_contact_match = re.search(
        r"\b(?:recruiter|contact|whatsapp|phone|mobile)[ \t]*"
        r"(?:number|no\.?)?[ \t]*[:\-][ \t]*(\+?\d[\d \t()-]{7,18}\d)",
        raw_text,
        re.IGNORECASE,
    )
    interview_line = next(
        (
            line.strip()
            for line in raw_text.splitlines()
            if re.search(r"\b(interview|interview round|assessment|screening)\b", line, re.IGNORECASE)
        ),
        None,
    )
    extracted_email = (extracted.get("email") or [None])[0]
    field_map = {
        "employer_name": extracted.get("company_name"),
        "job_role": extracted.get("job_role"),
        "salary": extracted.get("salary"),
        "salary_monthly_inr": (
            extracted.get("salary_normalized")
            if extracted.get("salary_period") == "monthly"
            else None
        ),
        "location": extracted.get("location"),
        "recruiter_name": recruiter_name_match.group(1).strip() if recruiter_name_match else None,
        "recruiter_contact": (
            recruiter_contact_match.group(1).strip()
            if recruiter_contact_match
            else (extracted.get("whatsapp_number") or [None])[0]
        ),
        "email": extracted_email,
        "email_domain": extracted_email.rsplit("@", 1)[1] if extracted_email and "@" in extracted_email else None,
        "apply_url": (extracted.get("url") or [None])[0],
        "interview_stages": interview_line,
        "payment_request": any([
            extracted.get("registration_fee"),
            extracted.get("application_fee"),
            extracted.get("processing_fee"),
            extracted.get("security_deposit")
        ]),
        "urgent_hiring": extracted.get("urgent_hiring"),
        "guaranteed_job": extracted.get("guaranteed_job")
    }

    existing_claims = db.query(models.Claim).filter(
        models.Claim.case_id == str(case_id),
        models.Claim.evidence_id == str(evidence_id)
    ).all()
    if existing_claims:
        return {
            "message": "Claims already extracted for this evidence",
            "case_id": case_id,
            "evidence_id": evidence_id,
            "claims": [
                {
                    "claim_id": claim.claim_id,
                    "field": claim.field,
                    "value": claim.value,
                    "status": claim.status
                }
                for claim in existing_claims
            ]
        }

    quote_terms = {
        "payment_request": ("fee", "charge", "deposit", "payment", "pay"),
        "urgent_hiring": ("urgent", "immediate", "limited", "hurry"),
        "guaranteed_job": ("guarantee", "guaranteed", "selection"),
    }

    def source_quote(field, value):
        if value is None:
            return ""
        candidates = value if isinstance(value, list) else [value]
        for line in raw_text.splitlines():
            lowered_line = line.lower()
            if any(
                str(candidate).lower() in lowered_line
                for candidate in candidates if candidate
            ):
                return line.strip()
            if any(term in field for term in quote_terms):
                if any(term in lowered_line for term in quote_terms[field]):
                    return line.strip()
        return ""

    saved = []
    for field, value in field_map.items():
        if value is None or value == [] or value is False:
            continue
        claim = models.Claim(
            claim_id=str(uuid4()),
            case_id=str(case_id),
            evidence_id=str(evidence_id),
            field=field,
            value=str(value),
            raw_quote=source_quote(field, value),
            extraction_method="deterministic_rules",
            confidence="medium",
            status="draft"
        )
        db.add(claim)
        db.flush()
        saved.append({
            "claim_id": claim.claim_id,
            "evidence_id": claim.evidence_id,
            "field": claim.field,
            "value": claim.value,
            "raw_quote": claim.raw_quote,
            "extraction_method": claim.extraction_method,
            "confidence": claim.confidence,
            "status": claim.status
        })
    db.commit()

    return {
        "message": "Claims extracted successfully",
        "case_id": case_id,
        "evidence_id": evidence_id,
        "claims": saved
    }


@app.post("/cases/{case_id}/evidence/{evidence_id}/extract/gemini")
def gemini_extract_evidence(
    case_id: int,
    evidence_id: int,
    request: GeminiConsentRequest,
    db: Session = Depends(get_db)
):
    if not request.confirm_cloud_processing:
        raise HTTPException(
            status_code=403,
            detail="Explicit consent is required before sending evidence to Gemini"
        )

    evidence = db.query(models.Evidence).filter(
        models.Evidence.id == evidence_id,
        models.Evidence.case_id == case_id
    ).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence not found")
    if not evidence.raw_text:
        raise HTTPException(
            status_code=422,
            detail="Gemini extraction requires readable text evidence"
        )

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="Gemini is not configured; deterministic extraction remains available"
        )

    try:
        response = extract_gemini_claims(
            evidence.raw_text,
            api_key,
            os.getenv("GEMINI_MODEL", "gemini-helium")
        )
    except (
        APIError,
        GeminiResponseError,
        ValidationError,
        httpx.TransportError,
        TimeoutError,
        ValueError,
    ) as error:
        logger.warning("Gemini extraction failed: %s", type(error).__name__)
        raise HTTPException(
            status_code=502,
            detail=(
                "Gemini extraction failed; no model-proposed claims were saved. "
                "Use deterministic extraction or retry later."
            )
        ) from error

    verifiable_claims, rejected_quotes = keep_verifiable_quotes(
        evidence.raw_text,
        response.claims
    )
    existing_fields = {
        claim.field
        for claim in db.query(models.Claim).filter(
            models.Claim.case_id == str(case_id),
            models.Claim.evidence_id == str(evidence_id)
        ).all()
    }

    saved = []
    skipped_existing = 0
    for proposal in verifiable_claims:
        if proposal.field in existing_fields:
            skipped_existing += 1
            continue
        claim = models.Claim(
            claim_id=str(uuid4()),
            case_id=str(case_id),
            evidence_id=str(evidence_id),
            field=proposal.field,
            value=proposal.value,
            raw_quote=proposal.raw_quote,
            extraction_method="gemini_structured",
            confidence="low",
            status="draft"
        )
        db.add(claim)
        db.flush()
        existing_fields.add(proposal.field)
        saved.append({
            "claim_id": claim.claim_id,
            "field": claim.field,
            "value": claim.value,
            "raw_quote": claim.raw_quote,
            "status": claim.status
        })

    db.add(models.AuditEvent(
        case_id=str(case_id),
        event_type="gemini_claims_proposed",
        details=(
            f"Gemini proposed {len(response.claims)} claims; saved {len(saved)}, "
            f"discarded {rejected_quotes} without exact source quotes, and skipped "
            f"{skipped_existing} duplicate fields."
        )
    ))
    db.commit()
    return {
        "message": "Gemini suggestions are drafts and require user review",
        "case_id": case_id,
        "evidence_id": evidence_id,
        "claims": saved,
        "discarded_unquoted_claims": rejected_quotes,
        "skipped_duplicate_fields": skipped_existing
    }


@app.get("/cases/{case_id}/claims")
def get_case_claims(case_id: int, db: Session = Depends(get_db)):
    claims = db.query(models.Claim).filter(models.Claim.case_id == str(case_id)).all()
    evidence_ids = {
        int(claim.evidence_id)
        for claim in claims
        if claim.evidence_id and str(claim.evidence_id).isdigit()
    }
    evidence_by_id = {
        str(item.id): item
        for item in db.query(models.Evidence).filter(
            models.Evidence.id.in_(evidence_ids)
        ).all()
    } if evidence_ids else {}
    return {
        "case_id": case_id,
        "claims": [
            {
                "claim_id": claim.claim_id,
                "evidence_id": claim.evidence_id,
                "field": claim.field,
                "value": claim.value,
                "raw_quote": claim.raw_quote,
                "extraction_method": claim.extraction_method,
                "confidence": claim.confidence,
                "status": claim.status,
                "source_label": (
                    evidence_by_id[str(claim.evidence_id)].source_label
                    if str(claim.evidence_id) in evidence_by_id
                    else None
                ),
                "captured_at": (
                    evidence_by_id[str(claim.evidence_id)].captured_at
                    if str(claim.evidence_id) in evidence_by_id
                    else None
                ),
            }
            for claim in claims
        ]
    }


@app.get("/cases/{case_id}/audit")
def get_case_audit_events(case_id: int, db: Session = Depends(get_db)):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    events = db.query(models.AuditEvent).filter(
        models.AuditEvent.case_id == str(case_id)
    ).order_by(models.AuditEvent.created_at.asc()).all()
    return {
        "case_id": case_id,
        "events": [
            {
                "event_type": event.event_type,
                "details": event.details,
                "created_at": event.created_at
            }
            for event in events
        ]
    }


@app.post("/cases/{case_id}/claims/{claim_id}/review")
def review_claim(
    case_id: int,
    claim_id: str,
    request: ClaimReviewRequest,
    db: Session = Depends(get_db)
):
    claim = db.query(models.Claim).filter(
        models.Claim.claim_id == claim_id,
        models.Claim.case_id == str(case_id)
    ).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    if request.status not in {"draft", "supported", "mismatch", "unverified", "user-reported"}:
        raise HTTPException(status_code=422, detail="Invalid claim status")

    if request.corrected_value is not None:
        previous_value = claim.value
        claim.value = request.corrected_value
    else:
        previous_value = claim.value
    claim.status = request.status

    db.add(models.AuditEvent(
        case_id=str(case_id),
        event_type="claim_reviewed",
        details=(
            f"Claim {claim_id} value changed from {previous_value!r} "
            f"to {claim.value!r}; status set to {request.status}"
        )
    ))
    db.commit()
    db.refresh(claim)
    return {
        "claim_id": claim.claim_id,
        "field": claim.field,
        "value": claim.value,
        "status": claim.status
    }


@app.post("/cases/{case_id}/compare")
def compare_case_claims(case_id: int, db: Session = Depends(get_db)):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    claims = db.query(models.Claim).filter(models.Claim.case_id == str(case_id)).all()
    groups = {}
    for claim in claims:
        groups.setdefault(claim.field, []).append(claim)

    comparisons = []
    db.query(models.ClaimComparison).filter(
        models.ClaimComparison.case_id == str(case_id)
    ).delete(synchronize_session=False)
    db.query(models.Finding).filter(
        models.Finding.case_id == str(case_id)
    ).delete(synchronize_session=False)
    core_fields = (
        "employer_name",
        "job_role",
        "salary",
        "location",
        "recruiter_name",
        "recruiter_contact",
        "email",
        "email_domain",
        "apply_url",
        "interview_stages",
        "payment_request",
        "urgent_hiring",
        "guaranteed_job",
    )
    for field in core_fields:
        groups.setdefault(field, [])

    for field, field_claims in groups.items():
        ordered = sorted(field_claims, key=lambda item: int(item.evidence_id) if item.evidence_id.isdigit() else 0)
        if len(ordered) < 2:
            comparisons.append({
                "field": field,
                "before_value": ordered[0].value if ordered else None,
                "after_value": None,
                "before_evidence_id": ordered[0].evidence_id if ordered else None,
                "after_evidence_id": None,
                "status": "not_checked",
                "reason": (
                    "Only one source contains this claim."
                    if ordered
                    else "No claim was extracted for this field."
                ),
            })
            continue
        for before_claim, after_claim in zip(ordered, ordered[1:]):
            comparison = compare_claims(before_claim, after_claim)
            comparisons.append(comparison)
            db.add(models.ClaimComparison(
                case_id=str(case_id),
                field=comparison["field"],
                before_value=comparison["before_value"],
                after_value=comparison["after_value"],
                before_evidence_id=comparison["before_evidence_id"],
                after_evidence_id=comparison["after_evidence_id"],
                status=comparison["status"],
                reason=comparison["reason"]
            ))
    evidence_ids = {
        int(evidence_id)
        for comparison in comparisons
        for evidence_id in (
            comparison.get("before_evidence_id"),
            comparison.get("after_evidence_id"),
        )
        if evidence_id and str(evidence_id).isdigit()
    }
    evidence_by_id = {
        str(item.id): item
        for item in db.query(models.Evidence).filter(
            models.Evidence.id.in_(evidence_ids)
        ).all()
    } if evidence_ids else {}
    for comparison in comparisons:
        for side in ("before", "after"):
            evidence = evidence_by_id.get(str(comparison.get(f"{side}_evidence_id")))
            comparison[f"{side}_source_label"] = evidence.source_label if evidence else None
            comparison[f"{side}_captured_at"] = evidence.captured_at if evidence else None
    db.commit()

    findings = []
    for comparison in comparisons:
        if comparison["status"] == "mismatch":
            findings.append({
                "finding_type": "CLAIM_DRIFT",
                "description": f"{comparison['field']} changed between evidence {comparison['before_evidence_id']} and {comparison['after_evidence_id']}.",
                "status": "unverified"
            })

    if findings:
        for finding in findings:
            db.add(models.Finding(
                case_id=str(case_id),
                finding_type=finding["finding_type"],
                description=finding["description"],
                status=finding["status"]
            ))
        db.commit()

    return {
        "case_id": case_id,
        "comparisons": comparisons,
        "findings": findings
    }


@app.get("/cases/{case_id}/findings")
def get_case_findings(case_id: int, db: Session = Depends(get_db)):
    findings = db.query(models.Finding).filter(models.Finding.case_id == str(case_id)).all()
    return {
        "case_id": case_id,
        "findings": [
            {
                "finding_type": item.finding_type,
                "description": item.description,
                "status": item.status
            }
            for item in findings
        ]
    }


@app.get("/cases/{case_id}/next-verification")
def get_next_verification(case_id: int, db: Session = Depends(get_db)):
    case = db.query(models.Case).filter(models.Case.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Case not found")

    stored_comparisons = db.query(models.ClaimComparison).filter(
        models.ClaimComparison.case_id == str(case_id)
    ).all()
    stored_findings = db.query(models.Finding).filter(
        models.Finding.case_id == str(case_id)
    ).all()
    stored_claims = db.query(models.Claim).filter(
        models.Claim.case_id == str(case_id)
    ).all()
    comparison_data = [
        {"field": item.field, "status": item.status}
        for item in stored_comparisons
    ]
    recommendation = rank_next_verification(
        comparison_data,
        stored_findings,
        stored_claims
    )
    recommended_fields = set(recommendation.pop("claim_fields", []))
    recommended_claims = [
        claim for claim in stored_claims if claim.field in recommended_fields
    ]
    evidence_ids = {
        int(claim.evidence_id)
        for claim in recommended_claims
        if claim.evidence_id and str(claim.evidence_id).isdigit()
    }
    evidence_by_id = {
        str(item.id): item
        for item in db.query(models.Evidence).filter(
            models.Evidence.id.in_(evidence_ids)
        ).all()
    } if evidence_ids else {}
    recommendation["evidence_refs"] = [
        {
            "evidence_id": evidence_id,
            "source_label": evidence_by_id[str(evidence_id)].source_label,
            "captured_at": evidence_by_id[str(evidence_id)].captured_at,
        }
        for evidence_id in sorted(evidence_ids)
        if str(evidence_id) in evidence_by_id
    ]
    return {
        "case_id": case_id,
        "pause_check": recommendation["priority"] == "pause_before_payment",
        "recommendation": recommendation
    }


@app.post("/feedback")
def submit_feedback(request: FeedbackRequest, db: Session = Depends(get_db)):
    claim = db.query(models.Claim).filter(
        models.Claim.claim_id == request.claim_id
    ).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")

    if request.corrected_value is not None:
        claim.value = request.corrected_value
        claim.status = "user-reported"

    feedback = models.Feedback(
        case_id=claim.case_id,
        claim_id=request.claim_id,
        corrected_value=request.corrected_value,
        comment=request.comment
    )
    db.add(feedback)
    db.add(models.AuditEvent(
        case_id=claim.case_id,
        event_type="claim_feedback",
        details=request.comment or "Claim corrected by user"
    ))
    db.commit()
    return {
        "message": "Feedback saved",
        "claim_id": request.claim_id,
        "value": claim.value,
        "status": claim.status
    }

@app.post("/cases/{case_id}/import-whatsapp")
async def import_whatsapp_chat(
    case_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    case = db.query(models.Case).filter(
        models.Case.id == case_id
    ).first()

    if not case:
        raise HTTPException(
            status_code=404,
            detail="Case not found"
        )

    if not file.filename.lower().endswith(".txt"):
        raise HTTPException(
            status_code=400,
            detail="Only TXT files are allowed"
        )

    content = await file.read()

    if not content:
        raise HTTPException(
            status_code=400,
            detail="File is empty"
        )

    import tempfile
    import os

    temp_path = None

    try:
        with tempfile.NamedTemporaryFile(
            delete=False,
            suffix=".txt"
        ) as temp_file:
            temp_file.write(content)
            temp_path = temp_file.name

        chat_data = read_whatsapp_txt(temp_path)

        evidence_path = save_evidence_file(
            content,
            file.filename
        )

        sha256_hash = calculate_sha256(content)

        evidence = models.Evidence(
            case_id=case.id,
            file_path=evidence_path,
            source_type="whatsapp_chat",
            source_label=file.filename,
            raw_text=chat_data["raw_text"],
            sha256=sha256_hash
        )

        db.add(evidence)
        db.commit()
        db.refresh(evidence)

        return {
            "message": "WhatsApp chat imported successfully",
            "case_id": case_id,
            "evidence_id": evidence.id,
            "source_type": evidence.source_type,
            "total_characters": chat_data["total_characters"],
            "sha256": evidence.sha256
        }

    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Import failed: {str(e)}"
        )

    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)
@app.get("/cases/{case_id}/graph")
def get_case_graph(
    case_id: int,
    db: Session = Depends(get_db)
):
    case = db.query(models.Case).filter(
        models.Case.id == case_id
    ).first()

    if not case:
        raise HTTPException(
            status_code=404,
            detail="Case not found"
        )

    evidence_items = db.query(models.Evidence).filter(
        models.Evidence.case_id == case.id
    ).all()

    nodes = []
    edges = []

    nodes.append({
        "id": f"case-{case.id}",
        "type": "case",
        "label": case.title
    })

    for evidence in evidence_items:
        evidence_node_id = f"evidence-{evidence.id}"

        nodes.append({
            "id": evidence_node_id,
            "type": "evidence",
            "label": evidence.source_label,
            "sha256": evidence.sha256
        })

        edges.append({
            "source": f"case-{case.id}",
            "target": evidence_node_id,
            "relationship": "contains"
        })

    return {
        "case_id": case.id,
        "nodes": nodes,
        "edges": edges
    }


class JobMessageScreenRequest(BaseModel):
    message: str

@app.post("/screen")
def screen_message(request: JobMessageScreenRequest):
    if not request.message.strip():
        raise HTTPException(status_code=422, detail="Message cannot be empty")
    result = screen_job_message(request.message)
    return {"success": True, "data": result}
