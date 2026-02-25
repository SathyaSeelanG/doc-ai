"""
Research Service.

Performs AI-powered research, fact-checking, and citation tasks on documents.
"""

import json
import logging
from typing import Dict, Any

from services.llm_provider import get_llm_provider

logger = logging.getLogger(__name__)


class ResearchService:
    """Performs AI-powered research and fact-checking on document HTML."""

    def __init__(self):
        self._provider = get_llm_provider()

    async def research_task(
        self,
        html: str,
        instruction: str,
        citation_style: str = "APA",
    ) -> Dict[str, Any]:
        """
        Fact-check, research, or add citations to document content.

        Returns:
            Dict with keys 'message' (str), 'html' (str|None), 'data' (dict)
        """
        system = (
            f"You are DocuMate AI Research Agent. "
            f"Output ONLY valid JSON. Citation Style: {citation_style}"
        )

        user = f"""You are DocuMate AI, a professional researcher and fact-checker.

INSTRUCTION: {instruction}
CITATION STYLE: {citation_style}

INPUT DOCUMENT (HTML):
{html}

TASK:
1. If the request is to add information or research: Provide detailed, fact-based content with {citation_style} citations.
2. If the request is to fact-check: Identify specific claims and verify them. State if they are "Verified", "Questionable", or "Inaccurate".
3. If the request is to add citations: Insert proper {citation_style} formatted citations into appropriate places in the text.
4. If the request is for statistics: Find and list relevant, verifiable statistics.
5. If the request is for a bibliography: Generate a professional bibliography based on cited sources in the document.

Return your response as a valid JSON object with:
1. "message": A summary of what you did.
2. "html": (Optional) The updated document HTML if you added content or citations directly.
3. "data": A dictionary of extracted research data:
   - "sources": List of sources used.
   - "facts": List of verified/researched facts.
   - "fact_check_results": List of {{ "claim": str, "status": str, "evidence": str }} if fact-checking.
   - "statistics": List of {{ "metric": str, "value": str, "source": str }}.
   - "bibliography": List of formatted strings.

RULES:
- Use grounding and maintain a professional tone.
- Ensure HTML remains valid and semantic.
- DO NOT wrap in markdown code blocks.
"""

        try:
            raw = await self._provider.complete(
                system=system,
                user=user,
                temperature=0.3,
                max_tokens=3000,
                json_mode=True,
            )
            result = json.loads(raw)
            logger.info("✅ Research task completed")
            return result

        except Exception as e:
            logger.error(f"❌ Research task failed: {e}")
            raise ValueError(f"Failed to perform research: {str(e)}")
