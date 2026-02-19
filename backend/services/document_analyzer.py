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
2. "analysis": A nested dictionary containing structured data relevant to the instruction.
   - For summaries: include "summary" (string), "sentence_count" (int).
   - For key points: include "key_points" (list of strings).
   - For readability: include "score" (int/float), "level" (string), "suggestions" (list of strings).
   - For tone: include "dominant_tone" (string), "sub_tones" (list), "analysis" (string).
   - For statistics: include "word_count" (int), "reading_time" (float in mins), "complexity" (string).
   - For quality/improvements: include "overall_score" (0-100), "strengths" (list), "weaknesses" (list), "recommendations" (list).

RULES:
- Be objective and thorough.
- Base analysis ONLY on the provided content.
- DO NOT wrap in markdown code blocks.
"""

        try:
            raw = self._provider.complete(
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
