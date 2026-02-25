"""
Document Analyzer service.

Performs AI-powered structured analysis on document HTML:
summary, key points, readability, tone, statistics, quality, SWOT.
"""

import json
import logging
from typing import Dict, Any

from services.llm_provider import get_llm_provider

logger = logging.getLogger(__name__)

_SYSTEM = "You are DocuMate AI. Output ONLY valid JSON."


class DocumentAnalyzer:
    """Runs structured analysis on document HTML content."""

    def __init__(self):
        self._provider = get_llm_provider()

    async def analyze_document(self, html: str, instruction: str) -> Dict[str, Any]:
        """
        Analyze a document based on the given instruction.

        Returns:
            Dict with keys 'explanation' (str) and 'analysis' (dict)
        """
        user = f"""You are DocuMate AI, an expert document analyst.

INSTRUCTION: {instruction}

INPUT DOCUMENT (HTML):
{html}

TASK:
Perform the requested analysis on the document.
Return your response as a valid JSON object with the following fields:
1. "explanation": A detailed, user-friendly explanation of your analysis.
2. "analysis": A structured dictionary containing:
   - "stats": {"word_count": int, "character_count": int, "reading_time_minutes": float, "complexity_index": float (0-10)}
   - "readability": {"flesch_score": float (0-100), "reading_level": string (e.g. "Executive", "Professional", "Technical")}
   - "tone": {"primary": string, "secondary": string, "formal_score": float (0.0-1.0)}
   - "swot": {"strengths": list[str], "weaknesses": list[str], "opportunities": list[str], "threats": list[str]}
   - "quality_index": {"overall": float (0-100), "clarity": float (0-100), "structure": float (0-100), "impact": float (0-100)}
   - "recommendations": list[str] (Short, actionable prompts to improve the document like '/fix grammar' or 'summarize this section')

RULES:
- Be objective and thorough.
- Base analysis ONLY on the provided content.
- DO NOT wrap in markdown code blocks.
- Ensure all numeric scores are realistic based on document length and vocabulary.
"""

        try:
            raw = await self._provider.complete(
                system=_SYSTEM,
                user=user,
                temperature=0.2,
                max_tokens=2000,
                json_mode=True,
            )
            result = json.loads(raw)
            logger.info("✅ Document analyzed successfully")
            return result

        except Exception as e:
            logger.error(f"❌ Document analysis failed: {e}")
            raise ValueError(f"Failed to analyze document: {str(e)}")
