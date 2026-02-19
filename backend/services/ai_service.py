"""
AIService facade — orchestrates the focused service modules.

All public method signatures are identical to the original monolithic service,
so routes (routes/ai.py, routes/documents.py) require zero changes.
"""

import re
import json
import logging
from datetime import datetime
from typing import Dict, Any, Optional

from models import EditInstruction, Document
from services.llm_provider import get_llm_provider, GEMINI_MODEL_MAP, _GEMINI_AVAILABLE
from services.command_processor import CommandProcessor
from services.content_generator import ContentGenerator
from services.document_analyzer import DocumentAnalyzer
from services.research_service import ResearchService

logger = logging.getLogger(__name__)


class AIService:
    """
    Facade for all AI capabilities.
    Routes delegate only to this class; all heavy logic lives in the focused modules.
    """

    def __init__(self):
        self._command_processor = CommandProcessor()
        self._content_generator = ContentGenerator()
        self._document_analyzer = DocumentAnalyzer()
        self._research_service  = ResearchService()
        self._provider          = get_llm_provider()
        # Expose model name so the health endpoint can read it
        self.model = self._provider.groq_model

    # ── Delegated methods ──────────────────────────────────────────────────────

    async def process_command(
        self,
        command: str,
        document: Document,
        element_id: Optional[str] = None,
    ) -> EditInstruction:
        return await self._command_processor.process_command(command, document, element_id)

    async def generate_initial_content(self, prompt: str) -> str:
        return await self._content_generator.generate_initial_content(prompt)

    async def generate_content(
        self,
        topic: str,
        action: str = "write",
        tone: str = "professional",
        count: int = 1,
        doc_type: str = "document",
        context: Optional[str] = None,
    ) -> str:
        return await self._content_generator.generate_content(
            topic, action, tone, count, doc_type, context
        )

    async def analyze_document(self, html: str, instruction: str) -> Dict[str, Any]:
        return await self._document_analyzer.analyze_document(html, instruction)

    async def research_task(
        self, html: str, instruction: str, citation_style: str = "APA"
    ) -> Dict[str, Any]:
        return await self._research_service.research_task(html, instruction, citation_style)

    # ── edit_document stays here: uses model routing + Gemini directly ─────────

    async def edit_document(
        self, html: str, instruction: str, model: Optional[str] = "groq"
    ) -> Dict[str, str]:
        """
        Process a full HTML document based on instruction.
        Routes to Groq or Gemini based on the `model` parameter.
        """
        try:
            # Strip HTML tags to reduce token count
            clean_text = re.sub(r'<[^>]+>', ' ', html)
            clean_text = re.sub(r'\s+', ' ', clean_text).strip()

            MAX_INPUT_CHARS = 6000
            if len(clean_text) > MAX_INPUT_CHARS:
                clean_text = clean_text[:MAX_INPUT_CHARS] + "\n\n[... document truncated ...]"
                logger.info(f"⚠️  Document truncated to {MAX_INPUT_CHARS} chars")

            # Detect insertion intent
            instr_lower = instruction.lower()
            prepend_keywords = [
                'first page', 'beginning', 'at the start', 'at the top',
                'before everything', 'before the', 'prepend', 'title page',
                'cover page', 'front page',
            ]
            append_keywords = [
                'add ', 'append ', 'insert ', 'new page', 'add page',
                'add a page', 'add three', 'add 3', 'add two', 'add 2',
                'add the', 'at the end', 'after', 'last page',
            ]

            is_prepend = any(kw in instr_lower for kw in prepend_keywords)
            is_append  = (not is_prepend) and any(kw in instr_lower for kw in append_keywords)

            if is_prepend:
                insert_mode_value = "prepend"
                task_desc = (
                    "The user wants to ADD new content at the BEGINNING of the document "
                    "(e.g. a title page, cover page). Generate ONLY the new content to prepend."
                )
                insert_position = "BEGINNING (before all existing content)"
            elif is_append:
                insert_mode_value = "append"
                task_desc = (
                    "The user wants to ADD new content at the END of the document. "
                    "Generate ONLY the new content to append."
                )
                insert_position = "END (after all existing content)"
            else:
                insert_mode_value = "replace"
                task_desc = None
                insert_position = None

            if is_prepend or is_append:
                prompt = f"""You are DocuMate AI, a document assistant.

INSTRUCTION: {instruction}

EXISTING DOCUMENT CONTENT (for context only — do NOT include this in your output):
{clean_text}

TASK:
{task_desc}
Do NOT repeat or include any existing document content in the "html" field.

PAGE SEPARATION RULE:
- If adding multiple pages, separate each page with: <hr class="page-break">
- Each page must be a self-contained HTML block.
- The pages will be inserted at the {insert_position}.

Output ONLY a valid JSON object:
{{
  "message": "Describe what new pages you added and where.",
  "html": "<only the NEW html content>",
  "insert_mode": "{insert_mode_value}"
}}
"""
            else:
                prompt = f"""You are DocuMate AI, a comprehensive document assistant.

INSTRUCTION: {instruction}

DOCUMENT CONTENT (plain text extracted from HTML):
{clean_text}

TASK:
1. Decide if the instruction requires a document modification or just an explanation/answer.
2. If modifying: rewrite the relevant section using valid semantic HTML.
   - Use rich formatting: headings, lists, tables, emphasis, separators.
3. PAGE SEPARATION RULE (CRITICAL):
   - If the user requests MULTIPLE PAGES, separate each page's content with: <hr class="page-break">
4. Response rules:
   - "message": A detailed, helpful explanation of what you did OR a direct answer.
   - "html": The full updated HTML body content.
   - Do NOT use generic phrases. Be specific.
5. Output ONLY a valid JSON object. No markdown code blocks.

OUTPUT FORMAT:
{{
  "message": "...",
  "html": "...",
  "insert_mode": "replace"
}}
"""

            system = (
                "You are DocuMate AI. Output ONLY valid JSON with keys "
                "'message', 'html', and 'insert_mode'. "
                "insert_mode must be one of: prepend, append, replace."
            )

            use_gemini = model in GEMINI_MODEL_MAP and _GEMINI_AVAILABLE
            logger.info(
                f"{'🔮 Gemini' if use_gemini else '⚡ Groq'}: "
                f"{'model=' + GEMINI_MODEL_MAP.get(model, '') if use_gemini else self.model}"
            )

            content = self._provider.complete(
                system=system,
                user=prompt,
                model=model,
                temperature=0.3,
                max_tokens=4096,
                json_mode=not use_gemini,
            )

            logger.info(f"✅ Document edited: {content[:100]}...")

            try:
                result = json.loads(content)
                if "html" not in result:
                    result["html"] = html
                if "message" not in result:
                    result["message"] = "Document updated."
                if "insert_mode" not in result:
                    old_append = result.get("append_mode", False)
                    result["insert_mode"] = (
                        "append" if old_append else
                        "prepend" if is_prepend else "replace"
                    )
                result["append_mode"] = result["insert_mode"] == "append"
                return result

            except json.JSONDecodeError:
                logger.warning("⚠️  AI returned non-JSON, wrapping as plain response")
                return {"html": html, "message": content, "insert_mode": "replace", "append_mode": False}

        except Exception as e:
            logger.error(f"❌ Failed to edit document: {e}")
            error_msg = str(e)
            if "json_validate_failed" in error_msg or "max completion tokens" in error_msg:
                return {
                    "html": html,
                    "message": (
                        "The document is too large to process in one pass. "
                        "Try selecting a specific section and using a more targeted instruction."
                    ),
                    "append_mode": False,
                    "insert_mode": "replace",
                }
            if "RESOURCE_EXHAUSTED" in error_msg or "429" in error_msg or "quota" in error_msg.lower():
                delay_match = re.search(r'retry in (\d+)', error_msg, re.IGNORECASE)
                delay_hint = f" Retry in ~{delay_match.group(1)}s." if delay_match else ""
                return {
                    "html": html,
                    "message": (
                        f"⚠️ Gemini quota exceeded (free tier limit reached).{delay_hint} "
                        "Switch to ⚡ Groq Llama in the model selector — it has no quota limits."
                    ),
                    "append_mode": False,
                    "insert_mode": "replace",
                }
            raise ValueError(f"Failed to edit document: {error_msg}")

    # ── generate_image stays here: simple URL builder ─────────────────────────

    async def generate_image(self, prompt: str, style: str = "photorealistic") -> str:
        """Generate an image URL via Pollinations.ai (free, no auth required)."""
        try:
            enhanced = f"{prompt}, {style}, highly detailed, 4k, professional composition"
            encoded  = enhanced.replace(" ", "%20")
            seed     = int(datetime.now().timestamp())
            url      = (
                f"https://image.pollinations.ai/prompt/{encoded}"
                f"?width=1024&height=1024&nologo=true&seed={seed}"
            )
            logger.info(f"✅ Generated image URL for prompt: {prompt[:30]}...")
            return url

        except Exception as e:
            logger.error(f"❌ Image generation failed: {e}")
            raise ValueError(f"Failed to generate image: {str(e)}")


# ── Singleton ──────────────────────────────────────────────────────────────────

_ai_service: Optional[AIService] = None


def get_ai_service() -> AIService:
    """Return the global AIService singleton."""
    global _ai_service
    if _ai_service is None:
        _ai_service = AIService()
    return _ai_service
