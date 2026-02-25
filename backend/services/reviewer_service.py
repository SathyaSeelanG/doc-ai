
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
                    f"Original Content:\n{original_html[:20000]}\n\n"
                    f"Instruction: {instruction}\n\n"
                    f"Edited Content:\n{edited_html[:50000]}\n\n"
                    "Did the edited content fulfill the instruction professionally and accurately?"
                ),
                temperature=0.2,
                json_mode=True
            )
            
            from services.json_utils import parse_ai_json
            return parse_ai_json(response)

        except Exception as e:
            logger.error(f"Review failed: {e}", exc_info=True)
            return {
                "status": "error",
                "score": 0.0,
                "feedback": f"Reviewer service encountered an error: {type(e).__name__}",
                "improvement_suggestions": None
            }

_reviewer_service = None

def get_reviewer_service() -> ReviewerService:
    global _reviewer_service
    if _reviewer_service is None:
        _reviewer_service = ReviewerService()
    return _reviewer_service
