"""
Document management routes - simplified with PostgreSQL database.
"""

from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks, Request
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
import logging
import uuid
from datetime import datetime

from models import (
    Document,
    ApiResponse,
    ImageGenerationRequest,
    ImageGenerationResponse,
    CreateDocumentRequest,
    DocumentVersionResponse,
    VersionDetailResponse,
    ExportRequest,
    ShareResponse,
    DocumentAnalysisResponse,
    RAGStatus,
)
from database import get_db
from db_models import DBDocument, GeneratedImage, DocumentVersion, AIInteraction, DocumentIndex
from services.image_gen import get_image_service
from services.ai_service import get_ai_service
from services.export_service_v2 import get_export_service
from services.rag_service import get_rag_service

from fastapi.responses import FileResponse, StreamingResponse
from io import BytesIO
import json
from datetime import datetime, timedelta

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/documents", tags=["Documents"])


@router.post("/", response_model=ApiResponse)
async def create_document(
    request: Optional[CreateDocumentRequest] = None,
    db: Session = Depends(get_db)
):
    """
    Create a new document, optionally with AI-generated content.
    """
    try:
        import re as _re
        doc_id = str(uuid.uuid4())
        title = "Untitled Document"
        content = ""
        elements = []
        # Track whether the caller supplied an explicit human-readable title
        explicit_title = False

        if request:
            if request.title:
                title = request.title
                explicit_title = True

            if request.prompt:
                # Generate initial content using AI
                logger.info(f"🤖 Generating content for prompt: {request.prompt}")
                try:
                    ai_service = get_ai_service()
                    generated_html = await ai_service.generate_initial_content(request.prompt, model=request.model or 'groq')

                    # Store as main content
                    content = generated_html
                    # Also create a container element for frontend compatibility
                    elements = [{
                        "id": "main-content",
                        "type": "container",
                        "content": generated_html,
                        "metadata": {"generated": True},
                        "style": {}
                    }]

                    # Derive a meaningful title from the first <h1> in the generated HTML
                    # when the caller did not provide an explicit title or sent the raw prompt.
                    # Using BeautifulSoup handles nested elements like <h1><span>Title</span></h1>.
                    if not explicit_title or len(title) > 100:
                        try:
                            from bs4 import BeautifulSoup as _BS
                            _soup = _BS(generated_html, 'html.parser')
                            _h1 = _soup.find('h1')
                            if _h1:
                                _raw_h1 = _h1.get_text(strip=True)
                                if _raw_h1:
                                    title = _raw_h1
                        except Exception:
                            pass  # Fall back to prompt-derived title

                except Exception as ai_error:
                    logger.error(f"❌ AI Generation failed, falling back to empty doc: {ai_error}")

        # Enforce DB column limit — VARCHAR(255)
        title = title[:255]

        # Create document in database
        db_document = DBDocument(
            id=doc_id,
            title=title,
            content=content,
            elements=elements,
            doc_metadata={}
        )
        
        db.add(db_document)
        db.commit()
        db.refresh(db_document)
        
        logger.info(f"✅ Created new document: {doc_id}")
        
        return ApiResponse(
            success=True,
            message="Document created successfully",
            data={"document_id": doc_id}
        )
        
    except Exception as e:
        logger.error(f"❌ Failed to create document: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create document")


@router.get("/trash", response_model=List[dict])
async def list_trashed_documents(db: Session = Depends(get_db)):
    """List soft-deleted documents."""
    try:
        documents = db.query(DBDocument).filter(DBDocument.is_deleted == True).all()
        return [
            {
                "id": doc.id,
                "title": doc.title,
                "created_at": doc.created_at,
                "updated_at": doc.updated_at,
                "deleted_at": doc.deleted_at,
                "elements_count": len(doc.elements)
            }
            for doc in documents
        ]
    except Exception as e:
        logger.error(f"❌ Failed to list trashed documents: {e}")
        raise HTTPException(status_code=500, detail="Failed to list trashed documents")


@router.get("/{doc_id}", response_model=Document)
async def get_document(doc_id: str, db: Session = Depends(get_db)):
    """
    Retrieve a document by ID.
    
    Args:
        doc_id: Document ID
        
    Returns:
        Document object
    """
    db_document = db.query(DBDocument).filter(DBDocument.id == doc_id, DBDocument.is_deleted == False).first()

    if not db_document:
        raise HTTPException(status_code=404, detail="Document not found")

    # Convert DB model to Pydantic model
    from models import DocumentElement
    
    document = Document(
        id=db_document.id,
        elements=[DocumentElement(**elem) for elem in db_document.elements],
        metadata=db_document.doc_metadata or {},
        created_at=db_document.created_at,
        updated_at=db_document.updated_at
    )
    
    return document


@router.put("/{doc_id}", response_model=ApiResponse)
async def update_document(
    doc_id: str,
    document: Document,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    """
    Update a document.
    
    Args:
        doc_id: Document ID
        document: Updated document
        
    Returns:
        ApiResponse confirming update
    """
    try:
        db_document = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
        
        if not db_document:
            raise HTTPException(status_code=404, detail="Document not found")
        
        # Update document fields
        db_document.elements = [elem.dict() for elem in document.elements]
        db_document.doc_metadata = document.metadata
        db_document.updated_at = datetime.utcnow()
        
        # Update content (concatenate all element contents for searchability)
        db_document.content = "\n".join([elem.content for elem in document.elements])
        
        db_document.updated_at = datetime.utcnow()
        db.commit()
        
        # Mark RAG index as 'indexing' immediately so the UI status bar reflects this
        index_row = db.query(DocumentIndex).filter(DocumentIndex.doc_id == doc_id).first()
        if not index_row:
            index_row = DocumentIndex(doc_id=doc_id)
            db.add(index_row)
        index_row.status = "indexing"
        db.commit()

        # Trigger background RAG indexing
        # FastAPI BackgroundTasks natively supports async functions \u2014 it awaits them
        # in the same event loop, so no wrapping needed.
        rag_service = get_rag_service()
        background_tasks.add_task(rag_service.index_document, doc_id, db_document.content)
        
        logger.info(f"✅ Updated document: {doc_id}")
        
        return ApiResponse(
            success=True,
            message="Document updated successfully",
            data={"document_id": doc_id}
        )
        
    except Exception as e:
        logger.error(f"❌ Failed to update document: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update document")


@router.delete("/{doc_id}", response_model=ApiResponse)
async def delete_document(doc_id: str, db: Session = Depends(get_db)):
    """
    Delete a document.
    
    Args:
        doc_id: Document ID
        
    Returns:
        ApiResponse confirming deletion
    """
    try:
        db_document = db.query(DBDocument).filter(DBDocument.id == doc_id, DBDocument.is_deleted == False).first()

        if not db_document:
            raise HTTPException(status_code=404, detail="Document not found")

        # Soft delete — preserves all versions, chat history, and AI interactions
        db_document.is_deleted = True
        db_document.deleted_at = datetime.utcnow()
        db.commit()

        logger.info(f"🗑️  Soft-deleted document: {doc_id}")

        return ApiResponse(
            success=True,
            message="Document moved to trash",
            data={"document_id": doc_id}
        )
        
    except Exception as e:
        logger.error(f"❌ Failed to delete document: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to delete document")


@router.get("/", response_model=List[dict])
async def list_documents(db: Session = Depends(get_db)):
    """
    List all documents (metadata only).
    
    Returns:
        List of document metadata
    """
    try:
        documents = db.query(DBDocument).filter(DBDocument.is_deleted == False)\
            .order_by(DBDocument.updated_at.desc())\
            .all()

        results = []
        for doc in documents:
            # Get the very last neural operation for this document
            last_op = db.query(AIInteraction)\
                .filter(AIInteraction.doc_id == doc.id)\
                .order_by(AIInteraction.timestamp.desc())\
                .first()
                
            results.append({
                "id": doc.id,
                "title": doc.title,
                "created_at": doc.created_at,
                "updated_at": doc.updated_at,
                "elements_count": len(doc.elements),
                "is_pinned": doc.is_pinned,
                "last_ai_action": last_op.user_command if last_op else None,
                "last_ai_type": last_op.action_taken if last_op else None,
                "last_ai_at": last_op.timestamp if last_op else None
            })
            
        return results
        
    except Exception as e:
        logger.error(f"❌ Failed to list documents: {e}")
        raise HTTPException(status_code=500, detail="Failed to list documents")


@router.post("/{doc_id}/generate-image", response_model=ImageGenerationResponse)
async def generate_image(
    doc_id: str,
    request: ImageGenerationRequest,
    db: Session = Depends(get_db)
):
    """
    Generate an image for the document.
    
    Args:
        doc_id: Document ID
        request: Image generation parameters
        
    Returns:
        ImageGenerationResponse with URL
    """
    try:
        db_document = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
        
        if not db_document:
            raise HTTPException(status_code=404, detail="Document not found")
        
        image_service = get_image_service()
        
        result = await image_service.generate_image(
            prompt=request.prompt,
            resolution=request.resolution
        )
        
        # Save generated image record to database
        generated_image = GeneratedImage(
            doc_id=doc_id,
            prompt=request.prompt,
            image_url=result["image_url"],
            element_id=request.element_id,
            image_metadata={"resolution": request.resolution}
        )
        
        db.add(generated_image)
        db.commit()
        
        return ImageGenerationResponse(
            image_url=result["image_url"],
            prompt_used=result["prompt_used"]
        )
        
    except Exception as e:
        logger.error(f"❌ Image generation failed: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Image generation failed: {str(e)}")


@router.post("/{doc_id}/versions", response_model=ApiResponse)
async def create_version(doc_id: str, db: Session = Depends(get_db)):
    """Create a new version snapshot manually"""
    try:
        doc = db.query(DBDocument).filter(DBDocument.id == doc_id, DBDocument.is_deleted == False).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")

        # Compute next sequential version number for this document
        max_ver = db.query(func.max(DocumentVersion.version_number)).filter(
            DocumentVersion.doc_id == doc_id
        ).scalar()
        next_ver = (max_ver or 0) + 1

        version = DocumentVersion(
            doc_id=doc_id,
            title=doc.title,
            content=doc.content,
            elements=doc.elements,
            version_number=next_ver,
        )
        db.add(version)
        db.commit()

        return ApiResponse(success=True, message="Version snapshot created", data={"version_number": next_ver})
    except Exception as e:
        logger.error(f"❌ Failed to create version: {e}")
        raise HTTPException(status_code=500, detail="Failed to create version")

@router.get("/{doc_id}/versions", response_model=List[DocumentVersionResponse])
async def list_versions(doc_id: str, db: Session = Depends(get_db)):
    """Get all versions"""
    try:
        versions = db.query(DocumentVersion)\
            .filter(DocumentVersion.doc_id == doc_id)\
            .order_by(DocumentVersion.created_at.desc())\
            .limit(20).all()
        
        return [
            DocumentVersionResponse(
                id=v.id,
                doc_id=v.doc_id,
                title=v.title or "Untitled Version",
                created_at=v.created_at,
                version_number=v.version_number,
            ) for v in versions
        ]
    except Exception as e:
        logger.error(f"❌ Failed to list versions: {e}")
        raise HTTPException(status_code=500, detail="Failed to list versions")

@router.get("/{doc_id}/versions/{version_id}", response_model=VersionDetailResponse)
async def get_version(doc_id: str, version_id: str, db: Session = Depends(get_db)):
    """Get full details of a specific version for preview"""
    try:
        version = db.query(DocumentVersion)\
            .filter(DocumentVersion.id == version_id, DocumentVersion.doc_id == doc_id)\
            .first()
        
        if not version:
            raise HTTPException(status_code=404, detail="Version not found")
            
        return VersionDetailResponse(
            id=version.id,
            doc_id=version.doc_id,
            title=version.title or "Untitled Version",
            created_at=version.created_at,
            content=version.content or "",
            elements=version.elements or []
        )
    except Exception as e:
        logger.error(f"❌ Failed to get version detail: {e}")
        raise HTTPException(status_code=500, detail="Failed to get version detail")

@router.post("/{doc_id}/restore/{version_id}", response_model=ApiResponse)
async def restore_version(doc_id: str, version_id: str, db: Session = Depends(get_db)):
    """Restore document to version"""
    try:
        version = db.query(DocumentVersion).filter(DocumentVersion.id == version_id).first()
        if not version:
            raise HTTPException(status_code=404, detail="Version not found")
            
        doc = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")
            
        # Create a backup of current state before restore
        max_ver = db.query(func.max(DocumentVersion.version_number)).filter(
            DocumentVersion.doc_id == doc_id
        ).scalar()
        backup = DocumentVersion(
            doc_id=doc_id,
            title=doc.title + " (Auto-Backup)",
            content=doc.content,
            elements=doc.elements,
            version_number=(max_ver or 0) + 1,
        )
        db.add(backup)
        
        # Restore
        doc.title = version.title
        doc.content = version.content
        doc.elements = version.elements
        doc.updated_at = datetime.utcnow()
        
        db.commit()
        
        return ApiResponse(success=True, message="Document restored to version")
    except Exception as e:
        logger.error(f"❌ Failed to restore version: {e}")
        raise HTTPException(status_code=500, detail="Failed to restore version")

@router.post("/{doc_id}/export")
async def export_document(doc_id: str, request: ExportRequest, db: Session = Depends(get_db)):
    """Export document to file"""
    try:
        doc = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")
        
        export_service = get_export_service()
        safe_title = "".join([c for c in doc.title if c.isalnum() or c in (' ', '-', '_')]).strip() or "document"
        
        # Use provided HTML or fallback to stored content
        content_to_export = request.html if request.html else doc.content
        
        if request.format == "pdf":
            # Pass HTML content and layout settings
            pdf_bytes = export_service.export_pdf(
                content_to_export, 
                doc.title,
                margins=request.margins,
                header_size=request.header_size,
                footer_size=request.footer_size,
                page_size=request.page_size
            )
            return StreamingResponse(
                BytesIO(pdf_bytes), 
                media_type="application/pdf", 
                headers={"Content-Disposition": f"attachment; filename={safe_title}.pdf"}
            )
            
        elif request.format == "docx":
            docx_bytes = export_service.export_docx(
                content_to_export, 
                doc.title,
                margins=request.margins,
                header_size=request.header_size,
                footer_size=request.footer_size,
                page_size=request.page_size
            )
            return StreamingResponse(
                BytesIO(docx_bytes), 
                media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document", 
                headers={"Content-Disposition": f"attachment; filename={safe_title}.docx"}
            )
            
        elif request.format == "html":
            html_content = export_service.export_html(
                content_to_export, 
                doc.title,
                margins=request.margins,
                header_size=request.header_size,
                footer_size=request.footer_size,
                page_size=request.page_size
            )
            return StreamingResponse(
                BytesIO(html_content.encode()), 
                media_type="text/html", 
                headers={"Content-Disposition": f"attachment; filename={safe_title}.html"}
            )
            
        elif request.format == "md":
            md_content = export_service.export_markdown(content_to_export)
            return StreamingResponse(
                BytesIO(md_content.encode()), 
                media_type="text/markdown", 
                headers={"Content-Disposition": f"attachment; filename={safe_title}.md"}
            )
            
        elif request.format == "txt":
            txt_content = export_service.export_txt(content_to_export)
            return StreamingResponse(
                BytesIO(txt_content.encode()), 
                media_type="text/plain", 
                headers={"Content-Disposition": f"attachment; filename={safe_title}.txt"}
            )
            
        else:
            raise HTTPException(status_code=400, detail="Unsupported format")
            
    except Exception as e:
        logger.error(f"❌ Export failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/{doc_id}/duplicate", response_model=ApiResponse)
async def duplicate_document(doc_id: str, db: Session = Depends(get_db)):
    """Duplicate document"""
    try:
        source_doc = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
        if not source_doc:
            raise HTTPException(status_code=404, detail="Document not found")
            
        new_doc = DBDocument(
            title=f"{source_doc.title} (Copy)",
            content=source_doc.content,
            elements=source_doc.elements,
            doc_metadata=source_doc.doc_metadata
        )
        db.add(new_doc)
        db.commit()
        db.refresh(new_doc)
        
        return ApiResponse(
            success=True, 
            message="Document duplicated", 
            data={"id": new_doc.id, "title": new_doc.title}
        )
    except Exception as e:
        logger.error(f"❌ Duplicate failed: {e}")
        raise HTTPException(status_code=500, detail="Failed to duplicate")

@router.get("/{doc_id}/share", response_model=ShareResponse)
async def share_document(doc_id: str, request: Request, db: Session = Depends(get_db)):
    """Generate shareable link and QR code"""
    try:
        # Build share URL from the incoming request's origin so it works in any environment.
        # The frontend runs on a different port, so we use the Referer header if present,
        # falling back to FRONTEND_URL env var, then a sensible default.
        import os
        referer = request.headers.get("referer", "")
        if referer:
            from urllib.parse import urlparse
            parsed = urlparse(referer)
            base = f"{parsed.scheme}://{parsed.netloc}"
        else:
            base = os.environ.get("FRONTEND_URL", "http://localhost:5173")

        link = f"{base}/share/{doc_id}"

        export_service = get_export_service()
        qr_code = export_service.generate_qr_code(link)

        return ShareResponse(
            link=link,
            qr_code=qr_code,
            expires_at=datetime.utcnow() + timedelta(days=7)
        )
    except Exception as e:
        logger.error(f"❌ Share failed: {e}")
        raise HTTPException(status_code=500, detail="Failed to generate share link")


# ---------------------------------------------------------------------------
# RAG Indexing endpoints
# ---------------------------------------------------------------------------

@router.post("/{doc_id}/index", response_model=RAGStatus)
async def index_document(doc_id: str, db: Session = Depends(get_db)):
    """Trigger RAG indexing for a document."""
    doc = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    # Upsert DocumentIndex row → status = indexing
    index_row = db.query(DocumentIndex).filter(DocumentIndex.doc_id == doc_id).first()
    if not index_row:
        index_row = DocumentIndex(doc_id=doc_id)
        db.add(index_row)
    index_row.status = "indexing"
    index_row.error_message = None
    db.commit()

    rag = get_rag_service()
    try:
        html_content = doc.content or ""
        chunks_count = await rag.index_document(doc_id, html_content)

        index_row.status = "ready"
        index_row.chunks_count = chunks_count
        index_row.last_indexed = datetime.utcnow()
        db.commit()
        logger.info(f"✅ RAG indexed doc {doc_id}: {chunks_count} chunks")
        return RAGStatus(status="ready", chunks_count=chunks_count, last_indexed=index_row.last_indexed)
    except Exception as e:
        logger.error(f"❌ RAG indexing failed for {doc_id}: {e}")
        index_row.status = "error"
        index_row.error_message = str(e)
        db.commit()
        return RAGStatus(status="error", chunks_count=0, message=str(e))


@router.post("/{doc_id}/clear-index", response_model=ApiResponse)
async def clear_document_index(doc_id: str, db: Session = Depends(get_db)):
    """Wipe the RAG index and database metadata for a document."""
    try:
        rag = get_rag_service()
        if rag.is_available:
            rag._delete_document_chunks(doc_id)
        
        index_row = db.query(DocumentIndex).filter(DocumentIndex.doc_id == doc_id).first()
        if index_row:
            db.delete(index_row)
            db.commit()
            
        return ApiResponse(success=True, message="Document semantic memory cleared")
    except Exception as e:
        logger.error(f"❌ Failed to clear index for {doc_id}: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{doc_id}/rag-status", response_model=RAGStatus)
async def get_rag_status(doc_id: str, db: Session = Depends(get_db)):
    """Return the current RAG indexing status for a document."""
    doc = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    index_row = db.query(DocumentIndex).filter(DocumentIndex.doc_id == doc_id).first()
    if not index_row:
        return RAGStatus(status="idle", chunks_count=0)

    return RAGStatus(
        status=index_row.status,
        chunks_count=index_row.chunks_count or 0,
        last_indexed=index_row.last_indexed,
        message=index_row.error_message,
    )


@router.post("/{doc_id}/undelete", response_model=ApiResponse)
async def undelete_document(doc_id: str, db: Session = Depends(get_db)):
    """Restore a soft-deleted document from the trash."""
    try:
        db_document = db.query(DBDocument).filter(
            DBDocument.id == doc_id, DBDocument.is_deleted == True
        ).first()

        if not db_document:
            raise HTTPException(status_code=404, detail="Document not found in trash")

        db_document.is_deleted = False
        db_document.deleted_at = None
        db.commit()

        logger.info(f"♻️  Restored document from trash: {doc_id}")

        return ApiResponse(success=True, message="Document restored from trash", data={"document_id": doc_id})
    except Exception as e:
        logger.error(f"❌ Failed to restore document: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to restore document")


@router.post("/{doc_id}/pin", response_model=ApiResponse)
async def toggle_pin_document(doc_id: str, db: Session = Depends(get_db)):
    """Toggle the pinning status of a document."""
    try:
        db_document = db.query(DBDocument).filter(
            DBDocument.id == doc_id, DBDocument.is_deleted == False
        ).first()

        if not db_document:
            raise HTTPException(status_code=404, detail="Document not found")

        db_document.is_pinned = not db_document.is_pinned
        db.commit()

        status = "pinned" if db_document.is_pinned else "unpinned"
        logger.info(f"📌 {status.capitalize()} document: {doc_id}")

        return ApiResponse(success=True, message=f"Document {status}", data={"is_pinned": db_document.is_pinned})
    except Exception as e:
        logger.error(f"❌ Failed to toggle pin: {e}")
        db.rollback()
        raise HTTPException(status_code=500, detail="Failed to toggle pin")
