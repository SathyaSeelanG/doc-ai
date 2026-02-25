"""
Database models for DocuMate AI.

SQLAlchemy ORM models for storing documents and AI interactions.
"""

from sqlalchemy import Column, String, Text, DateTime, JSON, Boolean, Integer, Float, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base
import uuid


class DBDocument(Base):
    """Document storage model"""
    __tablename__ = "documents"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String(255), nullable=False, default="Untitled Document")
    content = Column(Text, nullable=False, default="")
    elements = Column(JSON, nullable=False, default=list)  # Store document structure as JSON
    doc_metadata = Column(JSON, default=dict)  # Renamed from 'metadata' to avoid SQLAlchemy conflict
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)
    is_deleted = Column(Boolean, default=False, nullable=False)
    is_pinned = Column(Boolean, default=False, nullable=False)
    deleted_at = Column(DateTime, nullable=True)
    
    # Relationships
    ai_interactions = relationship("AIInteraction", back_populates="document", cascade="all, delete-orphan")
    versions = relationship("DocumentVersion", back_populates="document", cascade="all, delete-orphan")
    
    def __repr__(self):
        return f"<Document(id={self.id}, title={self.title})>"

class DocumentVersion(Base):
    """Document version history"""
    __tablename__ = "document_versions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    doc_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    title = Column(String(255))
    content = Column(Text)  # Full HTML content
    elements = Column(JSON)  # JSON structure
    version_number = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    # Relationships
    document = relationship("DBDocument", back_populates="versions")

    def __repr__(self):
        return f"<DocumentVersion(id={self.id}, doc={self.doc_id})>"


class AIInteraction(Base):
    """AI interaction history"""
    __tablename__ = "ai_interactions"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    doc_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    user_command = Column(Text, nullable=False)
    action_taken = Column(String(100), nullable=False)  # update_style, insert_element, etc.
    target_element_id = Column(String(100))
    changes_applied = Column(JSON, default=dict)
    success = Column(Boolean, default=True, nullable=False)
    error_message = Column(Text)
    confidence = Column(Float, default=0.9)  # 0.0-1.0
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    # Relationships
    document = relationship("DBDocument", back_populates="ai_interactions")
    
    def __repr__(self):
        return f"<AIInteraction(id={self.id}, command={self.user_command[:30]}...)>"


class GeneratedImage(Base):
    """AI-generated images"""
    __tablename__ = "generated_images"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    doc_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"))
    prompt = Column(Text, nullable=False)
    image_url = Column(String(500), nullable=False)
    file_path = Column(String(500))  # Local storage path
    element_id = Column(String(100))
    image_metadata = Column(JSON, default=dict)  # Renamed from 'metadata'
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    def __repr__(self):
        return f"<GeneratedImage(id={self.id}, prompt={self.prompt[:30]}...)>"


class DocumentIndex(Base):
    """Tracks the RAG indexing state for each document."""
    __tablename__ = "document_indexes"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    doc_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"),
                    nullable=False, unique=True)
    status = Column(String(20), default="idle", nullable=False)
    # idle | indexing | ready | error
    chunks_count = Column(Integer, default=0)
    last_indexed = Column(DateTime)
    error_message = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow,
                        onupdate=datetime.utcnow, nullable=False)

    document = relationship("DBDocument", backref="index_state")

    def __repr__(self):
        return f"<DocumentIndex(doc={self.doc_id}, status={self.status})>"


class DBChatMessage(Base):
    """Chat message persistence model"""
    __tablename__ = "chat_messages"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    doc_id = Column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    role = Column(String(20), nullable=False)  # user, assistant
    content = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False)
    
    def __repr__(self):
        return f"<ChatMessage(id={self.id}, role={self.role}, doc={self.doc_id})>"
