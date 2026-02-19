"""
Document management routes - simplified with PostgreSQL database.
"""

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session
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
        doc_id = str(uuid.uuid4())
        title = "Untitled Document"
        content = ""
        elements = []
        
        if request:
            if request.title:
                title = request.title
                
            if request.prompt:
                # Generate initial content using AI
                logger.info(f"🤖 Generating content for prompt: {request.prompt}")
                try:
                    ai_service = get_ai_service()
                    generated_html = await ai_service.generate_initial_content(request.prompt)
                    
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
                except Exception as ai_error:
                    logger.error(f"❌ AI Generation failed, falling back to empty doc: {ai_error}")
        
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


@router.get("/{doc_id}", response_model=Document)
async def get_document(doc_id: str, db: Session = Depends(get_db)):
    """
    Retrieve a document by ID.
    
    Args:
        doc_id: Document ID
        
    Returns:
        Document object
    """
    db_document = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
    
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
        db_document = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
        
        if not db_document:
            raise HTTPException(status_code=404, detail="Document not found")
        
        # Delete document (cascade will delete related AI interactions)
        db.delete(db_document)
        db.commit()
        
        logger.info(f"🗑️  Deleted document: {doc_id}")
        
        return ApiResponse(
            success=True,
            message="Document deleted successfully",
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
        documents = db.query(DBDocument).all()
        
        return [
            {
                "id": doc.id,
                "title": doc.title,
                "created_at": doc.created_at,
                "updated_at": doc.updated_at,
                "elements_count": len(doc.elements)
            }
            for doc in documents
        ]
        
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
        doc = db.query(DBDocument).filter(DBDocument.id == doc_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")
            
        version = DocumentVersion(
            doc_id=doc_id,
            title=doc.title,
            content=doc.content,
            elements=doc.elements
        )
        db.add(version)
        db.commit()
        
        return ApiResponse(success=True, message="Version snapshot created")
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
                created_at=v.created_at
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
        backup = DocumentVersion(
            doc_id=doc_id,
            title=doc.title + " (Auto-Backup)",
            content=doc.content,
            elements=doc.elements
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
            # Pass HTML content directly for now
            pdf_bytes = export_service.export_pdf(content_to_export, doc.title)
            return StreamingResponse(
                BytesIO(pdf_bytes), 
                media_type="application/pdf", 
                headers={"Content-Disposition": f"attachment; filename={safe_title}.pdf"}
            )
            
        elif request.format == "docx":
            docx_bytes = export_service.export_docx(content_to_export, doc.title)
            return StreamingResponse(
                BytesIO(docx_bytes), 
                media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document", 
                headers={"Content-Disposition": f"attachment; filename={safe_title}.docx"}
            )
            
        elif request.format == "html":
            html_content = export_service.export_html(content_to_export, doc.title)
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
async def share_document(doc_id: str, db: Session = Depends(get_db)):
    """Generate shareable link and QR code"""
    try:
        # In real app, generate a unique token
        link = f"http://localhost:5173/share/{doc_id}"
        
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
