import re
import json
import logging
from typing import Dict, Any, Optional, List

from services.llm_provider import get_llm_provider, get_rag_service
from services.html_utils import (
    clean_html,
    get_smart_context,
    extract_doc_metadata
)
from services.json_utils import parse_ai_json

logger = logging.getLogger(__name__)

class SmartEditService:
    def __init__(self):
        self._provider = get_llm_provider()

    async def smart_edit_document(
        self,
        html: str,
        instruction: str,
        doc_id: Optional[str] = None,
        model: str = "groq",
        chat_history: list = [],
        cursor_page: int = 1,
        total_pages: int = 1,
        selection_text: str = "",
        system_prompt: str = ""
    ) -> dict:
        """
        LLM-only smart document editing.
        """
        try:
            user_prompt = self._build_user_prompt(
                html, instruction, doc_id, chat_history, cursor_page, total_pages, selection_text
            )

            response = await self._provider.complete(
                system=system_prompt,
                user=user_prompt,
                model=model,
                temperature=0.3,
                json_mode=True
            )

            return parse_ai_json(response)

        except Exception as e:
            logger.error(f"Smart edit failed: {e}")
            raise e

    async def stream_smart_edit_document(
        self,
        html: str,
        instruction: str,
        doc_id: Optional[str] = None,
        model: str = "groq",
        chat_history: list = [],
        cursor_page: int = 1,
        total_pages: int = 1,
        selection_text: str = "",
        system_prompt: str = ""
    ):
        """
        Streaming version of smart_edit_document.
        Yields tokens for the HTML part of the response.
        Note: This currently assumes the action is 'html_update'.
        For simplicity in streaming, we instruct the LLM to return RAW HTML
        instead of JSON when in streaming mode.
        """
        try:
            # We add a specific instruction for streaming mode to NOT use JSON
            streaming_instruction = (
                "\n\nSTREAMING MODE: Return ONLY the raw HTML content requested. "
                "Do NOT wrap in JSON. Do NOT include markdown fences. "
                "The user wants you to 'continue' or 'edit' the document directly."
            )
            
            user_prompt = self._build_user_prompt(
                html, instruction, doc_id, chat_history, cursor_page, total_pages, selection_text
            )
            user_prompt += streaming_instruction

            async for token in self._provider.stream_complete(
                system=system_prompt,
                user=user_prompt,
                model=model,
                temperature=0.4
            ):
                # Basic cleaning of markdown on the fly
                yield token.replace("```html", "").replace("```", "")

        except Exception as e:
            logger.error(f"Stream smart edit failed: {e}")
            raise e

    def _build_user_prompt(
        self,
        html: str,
        instruction: str,
        doc_id: Optional[str] = None,
        chat_history: list = [],
        cursor_page: int = 1,
        total_pages: int = 1,
        selection_text: str = ""
    ) -> str:
        doc_metadata = extract_doc_metadata(chat_history)
        smart_context = get_smart_context(html, cursor_page, total_pages)
        
        # Semantic Memory (RAG)
        semantic_memory_block = ""
        if doc_id:
            try:
                rag = get_rag_service()
                if rag.is_available:
                    chunks = rag.retrieve(doc_id, instruction, top_k=3)
                    if chunks:
                        semantic_memory_block = "SEMANTIC MEMORY (RELEVANT EXCERPTS):\n"
                        for c in chunks:
                            semantic_memory_block += f"• {c.content}\n"
                        semantic_memory_block += "\n"
            except Exception as e:
                logger.warning(f"RAG retrieval failed: {e}")

        metadata_block = ""
        if any(doc_metadata.values()):
            metadata_block = "PROJECT METADATA:\n"
            for k, v in doc_metadata.items():
                if v: metadata_block += f"{k}: {v}\n"
            metadata_block += "\n"

        selection_block = f'Selected text: "{selection_text[:500]}"\n' if selection_text.strip() else ""
        history_block = "\n".join([f"{t.get('role')}: {t.get('content')[:200]}" for t in chat_history[-10:]])

        return f"{metadata_block}{semantic_memory_block}{selection_block}CONTEXT:\n{smart_context}\n\nHISTORY:\n{history_block}\n\nINSTRUCTION: {instruction}"
