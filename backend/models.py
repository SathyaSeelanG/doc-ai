from pydantic import BaseModel, Field, ValidationError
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
    title: Optional[str] = Field(default="Untitled Document", max_length=255)
    prompt: Optional[str] = Field(default=None, max_length=5000)
    model: Optional[Literal["groq", "gemini-flash", "gemini-pro"]] = "groq"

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
    doc_id: str = Field(..., min_length=1, max_length=100)
    html: str = Field(..., max_length=500_000)
    instruction: str = Field(..., min_length=1, max_length=2000)
    model: Optional[Literal["groq", "gemini-flash", "gemini-pro"]] = "groq"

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
    topic: str = Field(..., min_length=1, max_length=500)
    action: str = Field(default="write", max_length=50)
    tone: str = Field(default="professional", max_length=50)
    count: int = Field(default=1, ge=1, le=20)
    doc_type: str = Field(default="document", max_length=50)
    context: Optional[str] = Field(default=None, max_length=50000)
    doc_id: Optional[str] = Field(default=None, max_length=100)

class GenerateContentResponse(BaseModel):
    """Response from content generation"""
    html: str
    message: str = "Content generated successfully"

# Image Generation Models
class ImageGenerationRequest(BaseModel):
    """Request to generate an image"""
    prompt: str = Field(..., min_length=1, max_length=1000)
    doc_id: str = Field(..., min_length=1, max_length=100)
    element_id: Optional[str] = Field(default=None, max_length=100)
    resolution: str = Field(default="1024x1024", max_length=20)

class ImageGenerationResponse(BaseModel):
    """Response from image generation"""
    image_url: str
    prompt_used: str
    timestamp: datetime = Field(default_factory=datetime.utcnow)

# Document Analysis Models
class DocumentStats(BaseModel):
    word_count: int
    character_count: int

# Global Search Models
class GlobalSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    limit: int = Field(default=10, ge=1, le=50)

class GlobalSearchResult(BaseModel):
    doc_id: str
    title: str
    snippet: str
    score: float

class GlobalSearchResponse(BaseModel):
    results: List[GlobalSearchResult]
    total: int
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
    doc_id: str = Field(..., min_length=1, max_length=100)
    html: str = Field(..., max_length=500_000)
    instruction: str = Field(..., min_length=1, max_length=2000)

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
    doc_id: str = Field(..., min_length=1, max_length=100)
    html: str = Field(..., max_length=500_000)
    instruction: str = Field(..., min_length=1, max_length=2000)
    target_text: Optional[str] = Field(default=None, max_length=50000)
    citation_style: str = Field(default="APA", max_length=20)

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
    version_number: Optional[int] = None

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
    margins: Optional[Dict[str, float]] = None  # in mm
    header_size: Optional[float] = None         # in mm
    footer_size: Optional[float] = None         # in mm

class ShareResponse(BaseModel):
    """Response for sharing document"""
    link: str
    qr_code: str
    expires_at: Optional[datetime] = None

# Planner Models
class PlannerRequest(BaseModel):
    """Request to create an execution plan"""
    instruction: str = Field(..., min_length=1, max_length=2000)
    doc_id: Optional[str] = None
    html: Optional[str] = None
    model: Optional[str] = "groq"

class PlanStep(BaseModel):
    """Single step in an execution plan"""
    id: int
    action: str
    description: str
    params: Optional[Dict[str, Any]] = None

class PlannerResponse(BaseModel):
    """Response with the generated plan"""
    goal: str
    steps: List[PlanStep]


# Smart Edit Models (LLM-only universal document control)
class ChatTurn(BaseModel):
    """Single turn in conversation history"""
    role: str  # "user" | "assistant"
    content: str


class PageOperation(BaseModel):
    """Structural page change returned by LLM (no content generated)"""
    action: str  # "add_pages" | "delete_page" | "insert_page" | "move_page"
    count: Optional[int] = None          # add_pages: how many
    page_number: Optional[int] = None   # delete_page: 1-based page to remove
    after_page: Optional[int] = None    # insert_page: insert after this 1-based page
    from_page: Optional[int] = None     # move_page: source
    to_page: Optional[int] = None       # move_page: destination
    content_hint: Optional[str] = None  # "blank"


class SmartEditRequest(BaseModel):
    """Universal LLM-only document edit request"""
    doc_id: str = Field(..., min_length=1, max_length=100)
    html: str = Field(..., max_length=500_000)
    instruction: str = Field(..., min_length=1, max_length=2000)
    model: Literal["groq", "gemini-flash", "gemini-pro"] = "groq"
    chat_history: List[ChatTurn] = []   # last 5-10 turns for multi-turn context
    cursor_page: int = Field(default=1, ge=1)
    total_pages: int = Field(default=1, ge=1)
    selection_text: str = Field(default="", max_length=50000)


class SmartEditResponse(BaseModel):
    """LLM decision: what to do with the document"""
    action_type: str      # "html_update" | "page_operation" | "answer" | "clarify"
    html: Optional[str] = None
    page_operation: Optional[PageOperation] = None
    insert_mode: str = "replace"
    target_page_index: Optional[int] = None
    page_settings: Optional[Dict[str, Any]] = None
    message: str = "Done."
    answer: Optional[str] = None
    append_mode: bool = False


class SmartEditLLMResponse(BaseModel):
    """Strict validation of the raw JSON returned by the LLM for smart_edit_document.

    Using Literal for action_type catches hallucinated or mis-cased values immediately
    rather than propagating them silently through the downstream logic.
    Falls back to a graceful 'answer' response on ValidationError.
    """
    action_type: Literal["html_update", "page_operation", "answer", "clarify"] = "answer"
    html: Optional[str] = None
    page_operation: Optional[Dict[str, Any]] = None
    insert_mode: str = "replace"
    target_page_index: Optional[int] = None
    page_settings: Optional[Dict[str, Any]] = None
    message: str = "Done."
    answer: Optional[str] = None

class ReviewRequest(BaseModel):
    original_html: str
    edited_html: str
    instruction: str

class ReviewResponse(BaseModel):
    status: Literal["pass", "fail"]
    score: float
    feedback: str
    improvement_suggestions: Optional[str] = None
class VisionAnalyzeRequest(BaseModel):
    """Request for multimodal image analysis"""
    doc_id: str
    image_data: str  # base64 encoded
    instruction: Optional[str] = None
    model: str = "gemini-flash"
    image_mime_type: str = "image/png"

class VisionAnalyzeResponse(BaseModel):
    """Response from vision analysis (compatible with SmartEditResponse)"""
    action_type: str
    html: Optional[str] = None
    message: str = "Analysis complete"
    answer: Optional[str] = None
