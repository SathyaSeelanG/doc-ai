"""
AI command processing routes - simplified without RAG.
"""

from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks
from starlette.requests import Request
from fastapi.responses import StreamingResponse as FastAPIStreamingResponse
from sqlalchemy.orm import Session
from typing import List
import logging
import json
import asyncio
from datetime import datetime

from models import (
    CommandRequest,
    EditDocumentRequest,
    EditDocumentResponse,
    EditInstruction,
    ApiResponse,
    AuditEntry,
    ChatMessage,
    CreateChatMessageRequest,
    GenerateContentRequest,
    GenerateContentResponse,
    ImageGenerationRequest,
    ImageGenerationResponse,
    DocumentAnalysisRequest,
    DocumentAnalysisResponse,
    ResearchTaskRequest,
    ResearchTaskResponse,
    RAGChatRequest,
    RAGChatResponse,
    SmartEditRequest,
    ReviewRequest,
    ReviewResponse,
    VisionAnalyzeRequest,
    VisionAnalyzeResponse,
    GlobalSearchRequest,
    GlobalSearchResult,
    GlobalSearchResponse,
)
from services.reviewer_service import get_reviewer_service
from database import get_db
from db_models import AIInteraction, DBChatMessage, DocumentIndex
from services.ai_service import get_ai_service
from services.rag_service import get_rag_service
from limiters import limiter

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/ai", tags=["AI Commands"])


@router.post("/process-command", response_model=EditInstruction)
async def process_command(
    request: CommandRequest,
    db: Session = Depends(get_db)
):
    """
    Process a natural language command and return structured edit instruction.
    
    This endpoint:
    1. Calls Groq LLM to generate edit instruction
    2. Validates content preservation rules
    3. Logs the action in database
    
    Args:
        request: CommandRequest with command, document, and optional element_id
        
    Returns:
        EditInstruction with action, changes, and explanation
        
    Raises:
        HTTPException: If command processing fails
    """
    try:
        logger.info(f"📝 Processing command: '{request.command}' for doc {request.doc_id}")
        
        # Get AI service
        ai_service = get_ai_service()
        
        # Process command
        edit_instruction = await ai_service.process_command(
            command=request.command,
            document=request.document,
            element_id=request.element_id
        )
        
        # Log action to database
        try:
            ai_interaction = AIInteraction(
                doc_id=request.doc_id,
                user_command=request.command,
                action_taken=edit_instruction.action,
                target_element_id=edit_instruction.target_element_id,
                changes_applied=edit_instruction.changes,
                success=True,
                confidence=edit_instruction.confidence
            )
            db.add(ai_interaction)
            db.commit()
        except Exception as e:
            logger.warning(f"⚠️  Failed to log AI interaction: {e}")
            # Don't fail the request if logging fails
        
        logger.info(f"✅ Command processed successfully: {edit_instruction.action}")
        return edit_instruction
        
    except ValueError as e:
        # Content preservation violation or processing error
        logger.warning(f"⚠️  Command rejected: {e}")
        
        # Log failed attempt
        try:
            ai_interaction = AIInteraction(
                doc_id=request.doc_id,
                user_command=request.command,
                action_taken="rejected",
                changes_applied={},
                success=False,
                error_message=str(e)
            )
            db.add(ai_interaction)
            db.commit()
        except Exception as log_err:
            logger.warning(f"⚠️  Failed to log rejected command: {log_err}")

        raise HTTPException(status_code=400, detail=str(e))
        
    except Exception as e:
        logger.error(f"❌ Unexpected error processing command: {e}")
        raise HTTPException(status_code=500, detail="Failed to process command")


@router.get("/audit/{doc_id}", response_model=List[AuditEntry])
async def get_audit_log(doc_id: str, db: Session = Depends(get_db)):
    """
    Retrieve audit log for a specific document.
    
    Args:
        doc_id: Document ID
        
    Returns:
        List of audit entries for the document
    """
    try:
        interactions = db.query(AIInteraction)\
            .filter(AIInteraction.doc_id == doc_id)\
            .order_by(AIInteraction.timestamp.desc())\
            .all()
        
        # Convert to AuditEntry format
        audit_entries = [
            AuditEntry(
                id=interaction.id,
                doc_id=interaction.doc_id,
                command=interaction.user_command,
                action_taken=interaction.action_taken,
                changes_applied=interaction.changes_applied,
                success=interaction.success,
                error_message=interaction.error_message,
                timestamp=interaction.timestamp
            )
            for interaction in interactions
        ]
        
        logger.info(f"📋 Retrieved {len(audit_entries)} audit entries for doc {doc_id}")
        return audit_entries
        
    except Exception as e:
        logger.error(f"❌ Failed to retrieve audit log: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve audit log")


@router.post("/edit-document")
async def edit_document(request: EditDocumentRequest, db: Session = Depends(get_db)):
    """
    Process full document layout/edit request.
    """
    try:
        logger.info(f"📝 Processing edit request for doc {request.doc_id} using model: {request.model}")
        ai_service = get_ai_service()
        result = await ai_service.edit_document(request.html, request.instruction, model=request.model)
        
        return {
            "html": result["html"],
            "message": result.get("message"),
            "page_settings": result.get("page_settings"),
            "append_mode": result.get("append_mode", False),
            "insert_mode": result.get("insert_mode", "replace"),
        }
    except Exception as e:
        logger.error(f"❌ Edit failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/smart-edit")
@limiter.limit("30/minute")
async def smart_edit(payload: SmartEditRequest, request: Request, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    """
    LLM-only universal document control endpoint.
    Every message is classified by the LLM which returns one of:
      html_update | page_operation | answer | clarify
    """
    logger.info(f"DEBUG: Entering smart_edit. Request type: {type(request)}")
    try:
        logger.info(
            f"🧠 smart-edit: doc={payload.doc_id} model={payload.model} "
            f"instruction={payload.instruction[:60]!r}"
        )
        ai_service = get_ai_service()
        result = await ai_service.smart_edit_document(
            html=payload.html,
            instruction=payload.instruction,
            doc_id=payload.doc_id,
            model=payload.model,
            chat_history=[t.dict() for t in payload.chat_history],
            cursor_page=payload.cursor_page,
            total_pages=payload.total_pages,
            selection_text=payload.selection_text,
        )

        # Trigger background re-indexing if the document was updated
        if result.get("action_type") == "html_update" and result.get("html"):
            try:
                rag_service = get_rag_service()
                if rag_service.is_available:
                    # Mark index as 'indexing' so UI status bar reflects the re-index immediately
                    index_row = db.query(DocumentIndex).filter(DocumentIndex.doc_id == payload.doc_id).first()
                    if not index_row:
                        index_row = DocumentIndex(doc_id=payload.doc_id)
                        db.add(index_row)
                    index_row.status = "indexing"
                    db.commit()
                    # Queue background re-indexing via BackgroundTasks (consistent with documents route)
                    background_tasks.add_task(rag_service.index_document, payload.doc_id, result["html"])
                    logger.info(f"🔄 Triggered background re-indexing for {payload.doc_id}")
            except Exception as reindex_err:
                logger.warning(f"⚠️  Background re-indexing trigger failed: {reindex_err}")

        # Audit log
        try:
            db.add(AIInteraction(
                doc_id=payload.doc_id,
                user_command=payload.instruction[:500],
                action_taken=result.get('action_type', 'smart_edit'),
                changes_applied={
                    'insert_mode': result.get('insert_mode'),
                    'has_html': bool(result.get('html')),
                    'has_page_op': bool(result.get('page_operation')),
                },
                success=True,
                confidence=0.9,
            ))
            db.commit()
        except Exception as log_err:
            logger.warning(f"⚠️  Failed to log smart_edit interaction: {log_err}")

        return result
    except Exception as e:
        logger.error(f"❌ smart-edit failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/analyze-vision", response_model=VisionAnalyzeResponse)
@limiter.limit("10/minute")
async def analyze_vision(payload: VisionAnalyzeRequest, request: Request, db: Session = Depends(get_db)):
    """
    Multimodal image analysis for screenshots and UI documentation.
    """
    try:
        logger.info(f"📸 analyze-vision: doc={payload.doc_id} model={payload.model}")
        ai_service = get_ai_service()
        result = await ai_service.vision_analyze(
            instruction=payload.instruction,
            image_data=payload.image_data,
            image_mime_type=payload.image_mime_type,
            model=payload.model
        )

        # Log interaction
        try:
            db.add(AIInteraction(
                doc_id=payload.doc_id,
                user_command=f"Vision: {payload.instruction or 'Analyze screenshot'}",
                action_taken=result.get('action_type', 'vision'),
                success=True,
                confidence=0.95
            ))
            db.commit()
        except Exception as log_err:
            logger.warning(f"⚠️  Failed to log vision interaction: {log_err}")

        return result
    except Exception as e:
        logger.error(f"❌ analyze-vision failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/review", response_model=ReviewResponse)
async def review_edit(payload: ReviewRequest):
    """
    Evaluate an AI edit for quality and instruction fulfillment.
    """
    try:
        reviewer = get_reviewer_service()
        result = await reviewer.review_edit(
            original_html=payload.original_html,
            edited_html=payload.edited_html,
            instruction=payload.instruction
        )
        return result
    except Exception as e:
        logger.error(f"❌ Review failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/generate-content", response_model=GenerateContentResponse)
@limiter.limit("20/minute")
async def generate_content(
    payload: GenerateContentRequest,
    request: Request,
    db: Session = Depends(get_db)
):
    """
    Generate document content based on structured parameters.
    """
    try:
        logger.info(f"✨ Generating content: {payload.action} for topic '{payload.topic}'")
        ai_service = get_ai_service()
        
        html = await ai_service.generate_content(
            topic=payload.topic,
            action=payload.action,
            tone=payload.tone,
            count=payload.count,
            doc_type=payload.doc_type,
            context=payload.context
        )
        
        # Optionally log this as an AI interaction
        if payload.doc_id:
            try:
                ai_interaction = AIInteraction(
                    doc_id=payload.doc_id,
                    user_command=f"Generate {payload.action}: {payload.topic}",
                    action_taken="generate_content",
                    changes_applied={"action": payload.action, "tone": payload.tone},
                    success=True,
                    confidence=0.95
                )
                db.add(ai_interaction)
                db.commit()
            except Exception as log_err:
                logger.warning(f"⚠️  Failed to log generate_content interaction: {log_err}")

        return GenerateContentResponse(html=html)
        
    except Exception as e:
        logger.error(f"❌ Generation failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/generate-image", response_model=ImageGenerationResponse)
async def generate_image(request: ImageGenerationRequest, db: Session = Depends(get_db)):
    """
    Generate an image using AI based on prompt.
    """
    try:
        logger.info(f"🎨 Generating image: {request.prompt}")
        ai_service = get_ai_service()
        image_url = await ai_service.generate_image(request.prompt)
        
        # Log interaction
        if request.doc_id:
            try:
                ai_interaction = AIInteraction(
                    doc_id=request.doc_id,
                    user_command=f"Generate image: {request.prompt}",
                    action_taken="generate_image",
                    changes_applied={"prompt": request.prompt},
                    success=True,
                    confidence=0.9
                )
                db.add(ai_interaction)
                db.commit()
            except Exception as log_err:
                logger.warning(f"⚠️  Failed to log generate_image interaction: {log_err}")

        return ImageGenerationResponse(
            image_url=image_url,
            prompt_used=request.prompt
        )
    except Exception as e:
        logger.error(f"❌ Image generation failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/analyze-document", response_model=DocumentAnalysisResponse)
@limiter.limit("10/minute")
async def analyze_document(payload: DocumentAnalysisRequest, request: Request, db: Session = Depends(get_db)):
    """
    Perform deep analysis on document content.
    """
    try:
        logger.info(f"🔍 Analyzing document: {payload.instruction[:50]}...")
        ai_service = get_ai_service()
        result = await ai_service.analyze_document(payload.html, payload.instruction)
        
        # Log interaction
        try:
            ai_interaction = AIInteraction(
                doc_id=payload.doc_id,
                user_command=f"Analyze: {payload.instruction[:100]}",
                action_taken="analyze_document",
                success=True,
                confidence=0.98
            )
            db.add(ai_interaction)
            db.commit()
        except Exception as log_err:
            logger.warning(f"⚠️  Failed to log analyze_document interaction: {log_err}")

        return DocumentAnalysisResponse(
            analysis=result.get("analysis", {}),
            explanation=result.get("explanation", "Analysis complete")
        )
    except Exception as e:
        logger.error(f"❌ Analysis failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/research-task", response_model=ResearchTaskResponse)
@limiter.limit("10/minute")
async def research_task(payload: ResearchTaskRequest, request: Request, db: Session = Depends(get_db)):
    """
    Perform AI research, fact-checking, or citation tasks.
    """
    try:
        logger.info(f"🧪 Researching: {payload.instruction[:50]}...")
        ai_service = get_ai_service()
        result = await ai_service.research_task(
            payload.html, 
            payload.instruction, 
            payload.citation_style
        )
        
        # Log interaction
        try:
            ai_interaction = AIInteraction(
                doc_id=payload.doc_id,
                user_command=f"Research: {payload.instruction[:100]}",
                action_taken="research_task",
                success=True,
                confidence=0.95
            )
            db.add(ai_interaction)
            db.commit()
        except Exception as log_err:
            logger.warning(f"⚠️  Failed to log research_task interaction: {log_err}")

        return ResearchTaskResponse(
            html=result.get("html"),
            data=result.get("data", {}),
            message=result.get("message", "Research task complete")
        )
    except Exception as e:
        logger.error(f"❌ Research failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/activity", response_model=List[AuditEntry])
async def get_global_activity(limit: int = 10, db: Session = Depends(get_db)):
    """
    Retrieve the most recent AI interactions across all documents.
    """
    try:
        interactions = db.query(AIInteraction)\
            .order_by(AIInteraction.timestamp.desc())\
            .limit(limit)\
            .all()
            
        return [
            AuditEntry(
                id=i.id,
                doc_id=i.doc_id,
                command=i.user_command,
                action_taken=i.action_taken,
                changes_applied=i.changes_applied or {},
                success=i.success,
                error_message=i.error_message,
                timestamp=i.timestamp
            )
            for i in interactions
        ]
    except Exception as e:
        logger.error(f"❌ Failed to retrieve global activity: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve activity")


@router.get("/chat/{doc_id}", response_model=List[ChatMessage])
async def get_chat_history(doc_id: str, db: Session = Depends(get_db)):
    """
    Retrieve chat history for a document.
    """
    try:
        messages = db.query(DBChatMessage)\
            .filter(DBChatMessage.doc_id == doc_id)\
            .order_by(DBChatMessage.timestamp.asc())\
            .all()
            
        return [
            ChatMessage(
                id=msg.id,
                doc_id=msg.doc_id,
                role=msg.role,
                content=msg.content,
                timestamp=msg.timestamp
            )
            for msg in messages
        ]
    except Exception as e:
        logger.error(f"❌ Failed to retrieve chat history: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve chat history")


@router.post("/chat/message", response_model=ChatMessage)
async def save_chat_message(request: CreateChatMessageRequest, db: Session = Depends(get_db)):
    """
    Save a chat message.
    """
    try:
        db_msg = DBChatMessage(
            doc_id=request.doc_id,
            role=request.role,
            content=request.content,
            timestamp=datetime.utcnow()
        )
        db.add(db_msg)
        db.commit()
        db.refresh(db_msg)
        
        return ChatMessage(
            id=db_msg.id,
            doc_id=db_msg.doc_id,
            role=db_msg.role,
            content=db_msg.content,
            timestamp=db_msg.timestamp
        )
    except Exception as e:
        logger.error(f"❌ Failed to save chat message: {e}")
        raise HTTPException(status_code=500, detail="Failed to save chat message")


# ---------------------------------------------------------------------------
# RAG-grounded Q&A endpoint  (A4)
# ---------------------------------------------------------------------------

@router.post("/chat/query", response_model=RAGChatResponse)
async def rag_chat_query(request: RAGChatRequest, db: Session = Depends(get_db)):
    """
    Answer a natural-language question about the document using RAG,
    while also being aware of the user's profile metadata.
    """
    ai_service = get_ai_service()
    rag = get_rag_service()
    
    # 1. Fetch chat history to extract user metadata
    history_msgs = db.query(DBChatMessage)\
        .filter(DBChatMessage.doc_id == request.doc_id)\
        .order_by(DBChatMessage.timestamp.asc())\
        .all()
    
    chat_history = [{"role": m.role, "content": m.content} for m in history_msgs]
    doc_metadata = ai_service.extract_doc_metadata(chat_history)
    
    # 2. Retrieve document context
    chunks = rag.retrieve(request.doc_id, request.query, top_k=request.top_k)

    context_text = "\n\n".join(
        f"[Chunk {i + 1}]: {c.content}" for i, c in enumerate(chunks)
    ) if chunks else "(No relevant document content found — answering from general knowledge.)"

    # 3. Build metadata block
    metadata_block = ""
    if any(doc_metadata.values()):
        metadata_block = "═══════════════════════════════════════\nUSER & PROJECT PROFILE\n═══════════════════════════════════════\n"
        if doc_metadata["user_name"]: metadata_block += f"User Name: {doc_metadata['user_name']}\n"
        if doc_metadata["project_title"]: metadata_block += f"Project Title: {doc_metadata['project_title']}\n"
        if doc_metadata["institution"]: metadata_block += f"Institution: {doc_metadata['institution']}\n"
        metadata_block += "\n"

    system_prompt = (
        "You are DocuMate AI, a helpful document assistant. "
        "Use the provided document excerpts and user profile below to answer accurately. "
        "If the answer is not in the excerpts or profile, say so clearly. "
        "Do NOT edit or modify the document."
    )
    user_prompt = (
        f"{metadata_block}"
        f"Document excerpts:\n{context_text}\n\n"
        f"Question: {request.query}"
    )

    try:
        answer = await ai_service._provider.complete(
            system=system_prompt,
            user=user_prompt,
            temperature=0.3,
            max_tokens=1024,
        )
    except Exception as e:
        logger.error(f"❌ RAG chat query failed: {e}")
        raise HTTPException(status_code=500, detail="RAG query failed")

    sources = [c.content[:120] + "…" for c in chunks]
    return RAGChatResponse(answer=answer, sources=sources, chunks_used=len(chunks))


@router.post("/chat/query/stream")
async def stream_rag_chat_query(request: RAGChatRequest, db: Session = Depends(get_db)):
    """
    Stream RAG-grounded chat results using Server-Sent Events.
    """
    async def event_generator():
        try:
            ai_service = get_ai_service()
            rag = get_rag_service()
            
            # 1. Fetch chat history (same as sync)
            history_msgs = db.query(DBChatMessage)\
                .filter(DBChatMessage.doc_id == request.doc_id)\
                .order_by(DBChatMessage.timestamp.asc())\
                .all()
            
            chat_history = [{"role": m.role, "content": m.content} for m in history_msgs]
            doc_metadata = ai_service.extract_doc_metadata(chat_history)
            
            # 2. Retrieve document context
            chunks = rag.retrieve(request.doc_id, request.query, top_k=request.top_k)
            
            # Send sources first so UI can show them immediately
            sources = [c.content[:120] + "…" for c in chunks]
            yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"

            context_text = "\n\n".join(
                f"[Chunk {i + 1}]: {c.content}" for i, c in enumerate(chunks)
            ) if chunks else "(No relevant document content found.)"

            # 3. Build metadata block (standardized)
            metadata_block = ""
            if any(doc_metadata.values()):
                metadata_block = "USER & PROJECT PROFILE:\n"
                for k, v in doc_metadata.items():
                    if v: metadata_block += f"{k}: {v}\n"
                metadata_block += "\n"

            system_prompt = (
                "You are DocuMate AI, a helpful document assistant. "
                "Use the provided excerpts to answer. Do NOT edit the document."
            )
            user_prompt = f"{metadata_block}Document excerpts:\n{context_text}\n\nQuestion: {request.query}"

            # 4. Stream tokens
            async for token in ai_service.stream_rag_chat(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                model="groq" # Default for chat
            ):
                yield f"data: {json.dumps({'type': 'token', 'token': token})}\n\n"
            
            yield f"data: {json.dumps({'type': 'done'})}\n\n"

        except Exception as e:
            logger.error(f"❌ RAG stream error: {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return FastAPIStreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )


# ---------------------------------------------------------------------------
# SSE streaming endpoint for edit-document  (A5)
# ---------------------------------------------------------------------------

@router.post("/generate-content/stream")
async def stream_generate_content(payload: GenerateContentRequest, request: Request):
    """
    Stream generated content tokens using Server-Sent Events.
    """
    async def event_generator():
        try:
            ai_service = get_ai_service()
            async for token in ai_service.stream_content(
                topic=payload.topic,
                action=payload.action,
                tone=payload.tone,
                count=payload.count,
                doc_type=payload.doc_type,
                context=payload.context,
                model=payload.model or "groq"
            ):
                # Format as SSE data
                yield f"data: {json.dumps({'token': token})}\n\n"
        except Exception as e:
            logger.error(f"❌ Content stream error: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return FastAPIStreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/smart-edit/stream")
async def stream_smart_edit_document(payload: SmartEditRequest, request: Request):
    """
    Stream smart-edit document tokens (raw HTML) using Server-Sent Events.
    Useful for 'Magic Continue' and other long content-generation tasks.
    """
    async def event_generator():
        try:
            ai_service = get_ai_service()
            async for token in ai_service.stream_smart_edit_document(
                html=payload.html,
                instruction=payload.instruction,
                doc_id=payload.doc_id,
                model=payload.model,
                chat_history=[t.dict() for t in payload.chat_history],
                cursor_page=payload.cursor_page,
                total_pages=payload.total_pages,
                selection_text=payload.selection_text
            ):
                yield f"data: {json.dumps({'token': token})}\n\n"
        except Exception as e:
            logger.error(f"❌ Smart-edit stream error: {e}")
            yield f"data: {json.dumps({'error': str(e)})}\n\n"

    return FastAPIStreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/edit-document/stream")
async def edit_document_stream(request: EditDocumentRequest):
    """
    Stream edit-document progress using Server-Sent Events.

    Yields SSE events:
    - {"type":"progress", "step":"...", "pct":N}   – intermediate progress
    - {"type":"result",   "html":"...", "message":"..."}  – final edited HTML
    - {"type":"error",    "message":"..."}           – on failure
    """

    async def event_generator():
        try:
            def sse(data: dict) -> str:
                return f"data: {json.dumps(data)}\n\n"

            yield sse({"type": "progress", "step": "Reading document…", "pct": 10})
            await asyncio.sleep(0)  # flush

            ai_service = get_ai_service()

            yield sse({"type": "progress", "step": "Generating changes…", "pct": 40})
            await asyncio.sleep(0)

            result = await ai_service.edit_document(
                html=request.html,
                instruction=request.instruction,
                model=request.model,
            )

            yield sse({"type": "progress", "step": "Applying edits…", "pct": 85})
            await asyncio.sleep(0)

            yield sse({
                "type": "result",
                "html": result.get("html", request.html),
                "message": result.get("message", "Done"),
                "pct": 100,
            })
        except Exception as e:
            logger.error(f"❌ SSE stream error: {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return FastAPIStreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/search/global", response_model=GlobalSearchResponse)
async def global_search(payload: GlobalSearchRequest, db: Session = Depends(get_db)):
    """
    Search across all documents using RAG.
    """
    try:
        rag = get_rag_service()
        if not rag.is_available:
            return GlobalSearchResponse(results=[], total=0)
            
        chunks = rag.global_search(payload.query, limit=payload.limit)
        
        # We need document titles for the results
        # Collect distinct doc_ids
        doc_ids = list(set(c.metadata.get("doc_id") for c in chunks if c.metadata.get("doc_id")))
        
        # Fetch documents to get titles
        from db_models import DBDocument
        docs = db.query(DBDocument).filter(DBDocument.id.in_(doc_ids)).all()
        doc_map = {d.id: d.title for d in docs}
        
        results = []
        for c in chunks:
            doc_id = c.metadata.get("doc_id")
            if not doc_id:
                continue
                
            results.append(GlobalSearchResult(
                doc_id=doc_id,
                title=doc_map.get(doc_id, "Untitled Document"),
                snippet=c.content,
                score=c.score or 0.0
            ))
        
        return GlobalSearchResponse(results=results, total=len(results))
    except Exception as e:
        logger.error(f"❌ Global search route failed: {e}")
        raise HTTPException(status_code=500, detail="Global search failed")


@router.get("/health")
async def ai_health_check():
    """
    Health check for AI service.
    
    Verifies:
    - Groq API initialization
    - Basic service availability
    
    Returns:
        Health status
    """
    try:
        # Check AI service initialization
        ai_service = get_ai_service()
        
        return {
            "status": "healthy",
            "groq_model": ai_service.model,
            "features": ["content_preservation", "style_editing", "image_generation"]
        }
        
    except Exception as e:
        logger.error(f"❌ Health check failed: {e}")
        raise HTTPException(status_code=503, detail=f"AI service unavailable: {str(e)}")
