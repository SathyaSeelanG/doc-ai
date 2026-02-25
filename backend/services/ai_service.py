import logging
import json
from pathlib import Path
from typing import Dict, Any, Optional

from models import EditInstruction, Document
from services.llm_provider import get_llm_provider

# Focused services and utils
from services.command_processor import CommandProcessor
from services.content_generator import ContentGenerator
from services.document_analyzer import DocumentAnalyzer
from services.research_service import ResearchService
from services.edit_document_service import EditDocumentService
from services.smart_edit_service import SmartEditService
from services.media_service import MediaService
from services import html_utils
from services import json_utils

logger = logging.getLogger(__name__)

_PROMPT_DIR = Path(__file__).parent / "prompts"

def _load_prompt(filename: str) -> str:
    """Load a prompt .txt file from the prompts/ directory."""
    path = _PROMPT_DIR / filename
    if path.exists():
        return path.read_text(encoding="utf-8").rstrip()
    return ""

class AIService:
    """
    Facade for all AI capabilities.
    Routes delegate only to this class; all heavy logic lives in specialized modules.
    """

    # ── Static helpers (delegated to html_utils for backward compatibility) ──
    @staticmethod
    def normalize_page_html(html: str) -> str:
        return html_utils.normalize_page_html(html)

    @staticmethod
    def find_section_page_index(pages: list, section_name: str) -> int | None:
        return html_utils.find_section_page_index(pages, section_name)

    @staticmethod
    def extract_doc_metadata(history):
        return html_utils.extract_doc_metadata(history)

    @staticmethod
    def clean_html(html_content: str) -> str:
        return html_utils.clean_html(html_content)

    @staticmethod
    def get_smart_context(raw_html: str, current_p: int, total_p: int, max_chars: int = 15000):
        return html_utils.get_smart_context(raw_html, current_p, total_p, max_chars)

    @staticmethod
    def extract_after_section(instruction: str) -> str | None:
        return html_utils.extract_after_section(instruction)

    def __init__(self):
        self._command_processor = CommandProcessor()
        self._content_generator = ContentGenerator()
        self._document_analyzer = DocumentAnalyzer()
        self._research_service  = ResearchService()
        self._edit_doc_service  = EditDocumentService()
        self._smart_edit_service = SmartEditService()
        self._media_service     = MediaService()
        self._provider          = get_llm_provider()
        
        # Expose model name for health check
        self.model = self._provider.groq_model
        
        # Load externalised system prompts
        self._smart_edit_system   = _load_prompt("smart_edit_system.txt")
        self._edit_resume_system  = _load_prompt("edit_document_resume.txt")
        self._edit_general_system = _load_prompt("edit_document_general.txt")

    # ── Delegated Operation Methods ──────────────────────────────────────────

    async def process_command(self, command: str, document: Document, element_id: Optional[str] = None) -> EditInstruction:
        return await self._command_processor.process_command(command, document, element_id)

    async def generate_initial_content(self, prompt: str, model: str = "groq") -> str:
        return await self._content_generator.generate_initial_content(prompt, model)

    async def generate_content(self, topic: str, action: str = "write", tone: str = "professional", count: int = 1, doc_type: str = "document", context: Optional[str] = None) -> str:
        return await self._content_generator.generate_content(topic, action, tone, count, doc_type, context)

    async def stream_content(self, topic: str, action: str = "write", tone: str = "professional", count: int = 1, doc_type: str = "document", context: Optional[str] = None, model: str = "groq"):
        async for chunk in self._content_generator.stream_content(
            topic, action, tone, count, doc_type, context, model
        ):
            yield chunk

    async def analyze_document(self, html: str, instruction: str) -> Dict[str, Any]:
        return await self._document_analyzer.analyze_document(html, instruction)

    async def research_task(self, html: str, instruction: str, citation_style: str = "APA") -> Dict[str, Any]:
        return await self._research_service.research_task(html, instruction, citation_style)

    async def edit_document(self, html: str, instruction: str, model: Optional[str] = "groq") -> Dict[str, Any]:
        system_prompts = {
            "resume": self._edit_resume_system,
            "general": self._edit_general_system
        }
        return await self._edit_doc_service.edit_document(html, instruction, model, system_prompts)

    async def smart_edit_document(self, html: str, instruction: str, doc_id: Optional[str] = None, model: str = "groq", chat_history: list = [], cursor_page: int = 1, total_pages: int = 1, selection_text: str = "") -> dict:
        return await self._smart_edit_service.smart_edit_document(
            html=html,
            instruction=instruction,
            doc_id=doc_id,
            model=model,
            chat_history=chat_history,
            cursor_page=cursor_page,
            total_pages=total_pages,
            selection_text=selection_text,
            system_prompt=self._smart_edit_system
        )

    async def stream_smart_edit_document(self, html: str, instruction: str, doc_id: Optional[str] = None, model: str = "groq", chat_history: list = [], cursor_page: int = 1, total_pages: int = 1, selection_text: str = ""):
        async for chunk in self._smart_edit_service.stream_smart_edit_document(
            html=html,
            instruction=instruction,
            doc_id=doc_id,
            model=model,
            chat_history=chat_history,
            cursor_page=cursor_page,
            total_pages=total_pages,
            selection_text=selection_text,
            system_prompt=self._smart_edit_system
        ):
            yield chunk

    async def vision_analyze(self, instruction: str, image_data: str, image_mime_type: str = "image/png", model: str = "gemini-flash") -> dict:
        vision_system = (self._smart_edit_system or "You are DocuMate AI.") + "\n\nVISION MODE: screenshot analysis."
        content = await self._provider.vision_complete(
            system=vision_system,
            user=instruction or "Analyze this screenshot.",
            image_data=image_data,
            image_mime_type=image_mime_type,
            model=model,
            temperature=0.4,
            json_mode=True
        )
        return json_utils.parse_ai_json(content)

    async def generate_image(self, prompt: str, style: str = "photorealistic") -> str:
        return await self._media_service.generate_image(prompt, style)

    async def stream_rag_chat(self, system_prompt: str, user_prompt: str, model: str = "groq"):
        async for chunk in self._provider.stream_complete(
            system=system_prompt,
            user=user_prompt,
            model=model,
            temperature=0.3
        ):
            yield chunk

# ── Singleton ──
_ai_service: Optional[AIService] = None

def get_ai_service() -> AIService:
    global _ai_service
    if _ai_service is None:
        _ai_service = AIService()
    return _ai_service
