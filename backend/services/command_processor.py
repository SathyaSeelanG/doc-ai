"""
Command Processor service.

Converts natural language commands into structured EditInstruction objects.
Also contains the content-preservation helpers (factual extraction + validation).
"""

import re
import json
import asyncio
import logging
from typing import Dict, Any, List, Optional

from models import EditInstruction, Document
from config import CONTENT_CHANGE_THRESHOLD
from services.llm_provider import get_llm_provider

logger = logging.getLogger(__name__)

# Keywords that indicate a creative rewrite where factual loss is acceptable
_CREATIVE_KEYWORDS = {
    "rewrite", "summary", "summarize", "tone", "professional",
    "simplify", "expand", "shorten", "grammar", "fix",
}

# Properties whose changes are always style-only (never factual)
_STYLE_ONLY_KEYS = {
    "fontSize", "fontFamily", "color", "backgroundColor", "border",
    "padding", "margin", "textAlign", "fontWeight", "fontStyle",
    "textDecoration", "lineHeight", "letterSpacing", "alignment",
}

# HTML tags that signal a structural (not purely textual) transformation
_STRUCTURAL_TAGS = ["<table", "<ul", "<ol", "<hr", "<blockquote"]

_SYSTEM_PROMPT_TEMPLATE = """You are DocuMate AI, a comprehensive document assistant.

CRITICAL ROLES:
1. **Document Editor**: You can modify structure, style, and formatting.
2. **Document Analyst**: You can answer questions, explain content, and summarize information within the document.

CRITICAL RULES:
✅ ALLOWED: Change fonts, colors, alignment, borders, spacing, formatting, add/modify styling
✅ ALLOWED: Transform content structure (e.g., list to table, text to list)
✅ ALLOWED: Answer user questions about the document in the "explanation" field.
❌ FORBIDDEN: Change numbers, dates, names, factual content, core text meaning (unless transforming structure or specifically asked to rewrite/summarize)
✅ MUST: Reference exact element IDs from the document structure if editing.
✅ MUST: Output ONLY valid JSON (no markdown, no explanations outside JSON)
✅ MUST: Provide a HELPFUL and DETAILED "explanation" that directly addresses the user's intent. If the user asks a question, answer it fully in the "explanation" field.
✅ CRITICAL: For 'replace_content', the 'content' field MUST be an HTML string. DO NOT return Tiptap JSON structure.

CURRENT DOCUMENT STRUCTURE:
{document_json}

USER COMMAND: "{user_command}"

OUTPUT SCHEMA (STRICT JSON):
{{
  "action": "update_style" | "insert_element" | "replace_content" | "generate_image" | "align_content" | "delete_element" | "none",
  "target_element_id": "string (or 'none' if only answering a question)",
  "changes": {{
    // For update_style: "fontSize", "color", "border", "fontFamily", etc.
    // For replace_content: "content" (HTML string)
    // For insert_element: "type", "content" (HTML string)
    // For generate_image: "imagePrompt", "resolution"
    // For align_content: "alignment" ("left"|"center"|"right")
    // Use an empty object {{}} if no document changes are needed (e.g., just answering a question)
  }},
  "preserve_content": true,
  "explanation": "Your detailed, helpful response to the user. Explain any changes made or answer questions directly and comprehensively.",
  "confidence": 0.95
}}

EXAMPLE (User asks a question):
{{
  "action": "none",
  "target_element_id": "none",
  "changes": {{}},
  "preserve_content": true,
  "explanation": "This document is a business plan for an AI-powered document editor. It outlines the market opportunity, technical roadmap, and financial projections for a 24-month period.",
  "confidence": 0.98
}}
"""


# ── Content preservation helpers ───────────────────────────────────────────────

def extract_factual_content(text: str) -> List[str]:
    """
    Extract factual tokens that should be preserved across edits.
    Catches currency, numbers, percentages, dates, and proper nouns.
    """
    tokens: List[str] = []

    # Numbers, currency, percentages
    tokens.extend(re.findall(r'[\$€£¥]?[\d,]+\.?\d*[\%]?\b', text))

    # Dates (ISO, US, EU formats)
    tokens.extend(re.findall(
        r'\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b',
        text,
    ))

    # Potential proper nouns (two or more capitalised words in sequence)
    tokens.extend(re.findall(r'\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b', text))

    return list(set(tokens))


def check_content_preservation(
    original_element: Dict[str, Any],
    proposed_changes: Dict[str, Any],
) -> tuple[bool, str]:
    """
    Validate that proposed changes don't violate factual-preservation rules.

    Returns:
        (is_allowed: bool, reason: str)
    """
    # Style-only changes are always safe
    if all(k in _STYLE_ONLY_KEYS for k in proposed_changes):
        return True, "Style-only changes"

    if "content" not in proposed_changes:
        return True, "Changes allowed"

    original_content = str(original_element.get("content", ""))
    new_content = str(proposed_changes["content"])

    is_structural = any(tag in new_content for tag in _STRUCTURAL_TAGS)

    original_facts = set(extract_factual_content(original_content))
    if not original_facts:
        return True, "No facts to preserve"

    new_facts = set(extract_factual_content(new_content))
    lost_facts = original_facts - new_facts

    # Structural transforms are allowed slightly more factual change
    threshold = CONTENT_CHANGE_THRESHOLD * 2 if is_structural else CONTENT_CHANGE_THRESHOLD

    loss_ratio = len(lost_facts) / len(original_facts)
    if loss_ratio > threshold:
        return (
            False,
            f"Factual loss too high ({loss_ratio * 100:.1f}%). "
            f"Missing: {list(lost_facts)[:5]}",
        )

    return True, "Changes allowed"


# ── Command processor ──────────────────────────────────────────────────────────

class CommandProcessor:
    """Processes NL commands into structured EditInstruction objects."""

    def __init__(self):
        self._provider = get_llm_provider()

    async def process_command(
        self,
        command: str,
        document: Document,
        element_id: Optional[str] = None,
    ) -> EditInstruction:
        """
        Process a natural language command and return a structured EditInstruction.

        Raises:
            ValueError: on content-preservation violation or parse failure
        """
        document_json = json.dumps(
            {
                "id": document.id,
                "elements": [
                    {
                        "id": elem.id,
                        "type": elem.type,
                        "content": elem.content,
                        "style": elem.style,
                    }
                    for elem in document.elements
                ],
            },
            indent=2,
        )

        prompt = _SYSTEM_PROMPT_TEMPLATE.format(
            document_json=document_json,
            user_command=command,
        )

        system = "You are DocuMate AI. Output ONLY valid JSON."
        max_retries = 3

        for attempt in range(max_retries):
            try:
                raw = await self._provider.complete(
                    system=system,
                    user=prompt,
                    temperature=0.3,
                    max_tokens=1024,
                    json_mode=True,
                )
                logger.info(f"🤖 LLM response: {raw[:200]}...")

                edit_data = json.loads(raw)
                edit_instruction = EditInstruction(**edit_data)

                # Content preservation check (skip for creative commands)
                is_creative = any(k in command.lower() for k in _CREATIVE_KEYWORDS)
                target_element = next(
                    (e for e in document.elements if e.id == edit_instruction.target_element_id),
                    None,
                )

                if (
                    target_element
                    and edit_instruction.action == "replace_content"
                    and not is_creative
                ):
                    allowed, reason = check_content_preservation(
                        original_element=target_element.dict(),
                        proposed_changes=edit_instruction.changes,
                    )
                    if not allowed:
                        raise ValueError(f"❌ Content preservation violation: {reason}")

                logger.info(
                    f"✅ Edit instruction: {edit_instruction.action} "
                    f"on {edit_instruction.target_element_id}"
                )
                return edit_instruction

            except json.JSONDecodeError:
                if attempt < max_retries - 1:
                    logger.warning(f"⚠️  Invalid JSON on attempt {attempt + 1}, retrying...")
                    prompt += (
                        "\n\nIMPORTANT: Your previous response was not valid JSON. "
                        "Output ONLY valid JSON, no markdown."
                    )
                    continue
                raise ValueError(
                    f"Failed to get valid JSON response after {max_retries} attempts"
                )

            except ValueError:
                raise

            except Exception as e:
                logger.error(f"❌ Error on attempt {attempt + 1}: {e}")
                if attempt == max_retries - 1:
                    raise

        raise ValueError("Command processing failed after maximum retries")
