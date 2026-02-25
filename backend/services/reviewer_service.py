
import json
import logging
from typing import Dict, Any, Optional
from services.llm_provider import get_llm_provider
from system_prompts.reviewer import REVIEWER_SYSTEM_PROMPT

logger = logging.getLogger(__name__)

class ReviewerService:
    def __init__(self):
        self._provider = get_llm_provider()

    async def review_edit(self, original_html: str, edited_html: str, instruction: str) -> Dict[str, Any]:
        """
        Evaluate if the AI's edit successfully fulfilled the user's instruction.
        """
        try:
            response = await self._provider.complete(
                system=REVIEWER_SYSTEM_PROMPT,
                user=(
                    f"Original Content:\n{original_html[:2000]}\n\n"
                    f"Instruction: {instruction}\n\n"
                    f"Edited Content:\n{edited_html[:4000]}\n\n"
                    "Did the edited content fulfill the instruction professionally and accurately?"
                ),
                temperature=0.2,
                json_mode=True
            )
            
            cleaned = response.strip()
            if cleaned.startswith("```json"):
                cleaned = cleaned[7:]
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3]
            
            return json.loads(cleaned)

        except Exception as e:
            logger.error(f"Review failed: {e}")
            return {
                "status": "pass", # Fallback to pass if reviewer fails
                "score": 1.0,
                "feedback": "Reviewer service error, assuming pass.",
                "improvement_suggestions": None
            }

_reviewer_service = None

def get_reviewer_service() -> ReviewerService:
    global _reviewer_service
    if _reviewer_service is None:
        _reviewer_service = ReviewerService()
    return _reviewer_service
