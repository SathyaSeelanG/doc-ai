
import json
import logging
from typing import List, Dict, Any, Optional
from services.llm_provider import get_llm_provider
from system_prompts.planner import PLANNER_SYSTEM_PROMPT

logger = logging.getLogger(__name__)

class PlannerService:
    def __init__(self):
        self._provider = get_llm_provider()

    async def create_plan(self, instruction: str, model: str = "llama3-70b-8192") -> Dict[str, Any]:
        """
        Decompose a high-level user instruction into a structured execution plan.
        """
        try:
            response = await self._provider.complete(
                system=PLANNER_SYSTEM_PROMPT,
                user=f"User Request: {instruction}",
                model=model,
                json_mode=True
            )
            
            # Clean and parse JSON
            cleaned = response.strip()
            if cleaned.startswith("```json"):
                cleaned = cleaned[7:]
            if cleaned.endswith("```"):
                cleaned = cleaned[:-3]
            
            return json.loads(cleaned)

        except Exception as e:
            logger.error(f"Failed to create plan: {e}")
            # Fallback to a single-step generic plan
            return {
                "goal": instruction,
                "steps": [
                    { "id": 1, "action": "edit", "description": instruction }
                ]
            }

_planner_service = None

def get_planner_service() -> PlannerService:
    global _planner_service
    if _planner_service is None:
        _planner_service = PlannerService()
    return _planner_service
