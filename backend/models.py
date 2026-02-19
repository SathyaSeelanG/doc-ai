from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any, Literal
from datetime import datetime

# Document Element Models
class DocumentElement(BaseModel):
    """Individual element in a document (header, paragraph, table, etc.)"""
    id: str
    type: Literal["header", "paragraph", "table", "list", "image", "container"]
    content: str
    metadata: Dict[str, Any] = Field(default_factory=dict)
    style: Dict[str, Any] = Field(default_factory=dict)
    embedding: Optional[List[float]] = None

class Document(BaseModel):
    """Complete document structure"""
    id: str
    elements: List[DocumentElement]
    metadata: Dict[str, Any] = Field(default_factory=dict)
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class CreateDocumentRequest(BaseModel):
    """Request to create a new document"""
    title: Optional[str] = "Untitled Document"
    prompt: Optional[str] = None

# RAG Pipeline Models
class DocumentChunk(BaseModel):
    """Chunk of document content with metadata for RAG"""
    chunk_id: str
    element_id: str
    element_type: str
    content: str
    metadata: Dict[str, Any]
    embedding: Optional[List[float]] = None
    score: Optional[float] = None  # Similarity score when retrieved

# AI Command Models
class CommandRequest(BaseModel):
    """User command request"""
    command: str
    document: Document
    doc_id: str
    element_id: Optional[str] = None

class EditDocumentRequest(BaseModel):
    """Request to edit full document layout/content via AI"""
    doc_id: str
    html: str
    instruction: str
    model: Optional[str] = "groq"  # "groq" | "gemini-flash" | "gemini-pro"

class EditDocumentResponse(BaseModel):
    html: str
    message: Optional[str] = None

class EditInstruction(BaseModel):
    """Structured AI response for document editing"""
    action: Literal["update_style", "insert_element", "replace_content", "generate_image", "align_content", "delete_element"]
    target_element_id: str
    changes: Dict[str, Any]
    preserve_content: bool = True
    explanation: str
    confidence: float = Field(ge=0.0, le=1.0, default=0.9)

class GenerateContentRequest(BaseModel):
    """Request to generate document content"""
    topic: str
    action: str = "write"
    tone: str = "professional"
    count: int = 1
    doc_type: str = "document"
    context: Optional[str] = None
    doc_id: Optional[str] = None

class GenerateContentResponse(BaseModel):
    """Response from content generation"""
    html: str
    message: str = "Content generated successfully"

# Image Generation Models
class ImageGenerationRequest(BaseModel):
    """Request to generate an image"""
    prompt: str
    doc_id: str
    element_id: Optional[str] = None
    resolution: str = "1024x1024"

class ImageGenerationResponse(BaseModel):
    """Response from image generation"""
    image_url: str
    prompt_used: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)

# Document Analysis Models
class DocumentStats(BaseModel):
    word_count: int
    character_count: int
    reading_time_minutes: float
    complexity_index: float

class ReadabilityAnalysis(BaseModel):
    flesch_score: float
    reading_level: str

class ToneAnalysis(BaseModel):
    primary: str
    secondary: Optional[str] = None
    formal_score: float

class QualityAnalysis(BaseModel):
    overall: float
    clarity: float
    structure: float
    impact: float

class SWOTAnalysis(BaseModel):
    strengths: List[str]
    weaknesses: List[str]
    opportunities: List[str]
    threats: List[str]

class AnalysisData(BaseModel):
    summary: Optional[str] = None
    key_points: Optional[List[str]] = None
    readability: Optional[ReadabilityAnalysis] = None
    tone: Optional[ToneAnalysis] = None
    stats: Optional[DocumentStats] = None
    quality: Optional[QualityAnalysis] = None
    swot: Optional[SWOTAnalysis] = None

class DocumentAnalysisRequest(BaseModel):
    """Request to analyze a document"""
    doc_id: str
    html: str
    instruction: str

class DocumentAnalysisResponse(BaseModel):
    """Response from document analysis"""
    analysis: AnalysisData
    explanation: str

# Research & Fact-Checking Models
class ClaimVerification(BaseModel):
    claim: str
    status: Literal['verified', 'refuted', 'unclear']
    source: Optional[str] = None

class ResearchStat(BaseModel):
    value: str
    context: str
    source: str

class ResearchSource(BaseModel):
    title: str
    url: str
    snippet: Optional[str] = None

class ResearchResult(BaseModel):
    claims_verified: Optional[List[ClaimVerification]] = None
    statistics: Optional[List[ResearchStat]] = None
    citations: Optional[List[str]] = None
    bibliography: Optional[List[str]] = None
    sources: Optional[List[ResearchSource]] = None

class ResearchTaskRequest(BaseModel):
    """Request for AI research or fact-checking"""
    doc_id: str
    html: str
    instruction: str
    target_text: Optional[str] = None
    citation_style: str = "APA"

class ResearchTaskResponse(BaseModel):
    """Response from research task"""
    html: Optional[str] = None
    data: ResearchResult
    message: str

# Audit Log Models
class AuditEntry(BaseModel):
    """Audit log entry for AI actions"""
    id: str
    doc_id: str
    user_id: Optional[str] = None
    command: str
    action_taken: str
    changes_applied: Dict[str, Any]
    success: bool
    error_message: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.now)

# API Response Models
class ApiResponse(BaseModel):
    """Standard API response wrapper"""
    success: bool
    message: str
    data: Optional[Any] = None
    error: Optional[str] = None

class RAGStatus(BaseModel):
    """RAG pipeline status"""
    status: Literal["idle", "indexing", "ready", "error"]
    chunks_count: int = 0
    last_indexed: Optional[datetime] = None
    message: Optional[str] = None


class RAGChatRequest(BaseModel):
    """Request for a RAG-grounded question-answering query"""
    doc_id: str
    query: str
    top_k: int = 5


class RAGChatResponse(BaseModel):
    """Response from RAG-grounded Q&A"""
    answer: str
    sources: List[str] = []
    chunks_used: int = 0

# Chat Persistence Models
class ChatMessage(BaseModel):
    """Chat message in history"""
    id: str
    doc_id: str
    role: Literal["user", "assistant"]
    content: str
    timestamp: datetime

class CreateChatMessageRequest(BaseModel):
    """Request to save a chat message"""
    doc_id: str
    role: Literal["user", "assistant"]
    content: str

# Version Control Models
class DocumentVersionResponse(BaseModel):
    """Summary of a document version"""
    id: str
    doc_id: str
    title: Optional[str]
    created_at: datetime

class VersionDetailResponse(DocumentVersionResponse):
    """Detailed version with content"""
    content: str
    elements: List[Any]

# Export & Share Models
class ExportRequest(BaseModel):
    """Request to export document"""
    format: Literal["pdf", "docx", "html", "md", "txt", "rtf"]
    include_images: bool = True
    page_size: str = "A4"
    html: Optional[str] = None

class ShareResponse(BaseModel):
    """Response for sharing document"""
    link: str
    qr_code: str
    expires_at: Optional[datetime] = None
