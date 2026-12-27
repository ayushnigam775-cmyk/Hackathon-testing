
from sqlalchemy import Column, Integer, String, Text, DateTime,ForeignKey
from sqlalchemy.sql import func
from database.db import Base
from datetime import datetime, timezone

class Case(Base):
    __tablename__ = "cases"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(String, unique=True, index=True)
    title = Column(String)
    description = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

class Evidence(Base):
    __tablename__ = "evidence_items"

    id = Column(Integer, primary_key=True, index=True)

    case_id = Column(
        Integer,
        ForeignKey("cases.id"),
        nullable=False
    )
    file_path = Column(String, nullable=True)
    source_type = Column(String, nullable=False)

    source_label = Column(String, nullable=False)

    captured_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )

    raw_text = Column(Text, nullable=True)

    sha256 = Column(String(64), nullable=True)


class Claim(Base):
    __tablename__ = "claims"

    id = Column(Integer, primary_key=True, index=True)
    claim_id = Column(String, unique=True, index=True)
    case_id = Column(String, index=True)
    evidence_id = Column(String)
    field = Column(String)
    value = Column(String)
    raw_quote = Column(Text)
    extraction_method = Column(String)
    confidence = Column(String)
    status = Column(String)


class ClaimComparison(Base):
    __tablename__ = "claim_comparisons"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(String, index=True)
    field = Column(String)
    before_value = Column(String)
    after_value = Column(String)
    before_evidence_id = Column(String)
    after_evidence_id = Column(String)
    status = Column(String)
    reason = Column(Text)


class Finding(Base):
    __tablename__ = "findings"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(String, index=True)
    finding_type = Column(String)
    description = Column(Text)
    status = Column(String)


class AuditEvent(Base):
    __tablename__ = "audit_events"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(String, index=True)
    event_type = Column(String)
    details = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Feedback(Base):
    __tablename__ = "feedback"

    id = Column(Integer, primary_key=True, index=True)
    case_id = Column(String, index=True)
    claim_id = Column(String)
    corrected_value = Column(String)
    comment = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

