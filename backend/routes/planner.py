
"""
AI Planner routes - Agentic Reasoning capabilities.
"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
import logging

from models import PlannerRequest, PlannerResponse, PlanStep
from database import get_db
from services.planner_service import get_planner_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/planner", tags=["Planner Agent"])

@router.post("/create-plan", response_model=PlannerResponse)
async def create_plan(request: PlannerRequest, db: Session = Depends(get_db)):
    """
    Decompose a complex instruction into a multi-step execution plan.
    """
    try:
        logger.info(f"🧠 Planning task: {request.instruction}")
        planner = get_planner_service()
        
        plan_data = await planner.create_plan(
            instruction=request.instruction, 
            doc_id=request.doc_id, # Now passing doc_id for grounded planning
            html=request.html,     # Now passing html for direct analysis
            model=request.model
        )
        
        # Convert to response model
        steps = [
            PlanStep(
                id=s.get("id"), 
                action=s.get("action"), 
                description=s.get("description"), 
                params=s.get("params")
            ) 
            for s in plan_data.get("steps", [])
        ]
        
        return PlannerResponse(
            goal=plan_data.get("goal", request.instruction),
            steps=steps
        )
        
    except Exception as e:
        logger.error(f"❌ Planning failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
