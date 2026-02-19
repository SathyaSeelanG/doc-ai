from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
import logging
import uvicorn

# Import configuration
from config import (
    validate_config,
    FRONTEND_URL,
    BACKEND_HOST,
    BACKEND_PORT,
    UPLOAD_DIR
)
import time

# Import routes
from routes import ai, documents, upload

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan events.
    
    Startup:
    - Validate configuration
    - Initialize database
    - Check database connection
    
    Shutdown:
    - Cleanup resources
    """
    # Startup
    logger.info("🚀 Starting DocuMate AI Backend...")
    
    # Validate environment variables
    config_valid = validate_config()
    if not config_valid:
        logger.warning("⚠️  Configuration incomplete - some features may not work")
    
    # Initialize database
    try:
        from database import init_db, check_db_connection
        import db_models  # Import models so SQLAlchemy knows about them
        
        logger.info("📦 Initializing database...")
        if check_db_connection():
            init_db()
            logger.info("✅ Database initialized successfully")
        else:
            logger.error("❌ Database connection failed - please check DATABASE_URL")
    except Exception as e:
        logger.error(f"❌ Database initialization failed: {e}")
        logger.warning("⚠️  Application starting without database")
    
    # Services will be initialized on first use (lazy loading)
    logger.info("📦 AI Services ready:")
    logger.info("   - Groq API (LLM)")
    logger.info("   - Gemini AI (Image Generation)")

    # Initialise RAG service (creates ChromaDB collection if not present)
    try:
        from services.rag_service import get_rag_service
        rag = get_rag_service()
        if rag._available:
            logger.info("   - RAG / ChromaDB (vector store)")
        else:
            logger.warning("   ⚠️  RAG unavailable – install chromadb & sentence-transformers")
    except Exception as rag_err:
        logger.warning(f"   ⚠️  RAG init skipped: {rag_err}")

    logger.info("✅ Backend ready!")
    
    yield
    
    # Shutdown
    logger.info("👋 Shutting down DocuMate AI Backend...")


# Create FastAPI app
app = FastAPI(
    title="DocuMate AI API",
    description="RAG-powered document editing API with AI assistant",
    version="1.0.0",
    lifespan=lifespan
)

@app.middleware("http")
async def add_process_time_header(request, call_next):
    start_time = time.time()
    response = await call_next(request)
    process_time = time.time() - start_time
    response.headers["X-Process-Time"] = str(process_time)
    logger.info(f"⏱️  {request.method} {request.url.path} processed in {process_time:.4f}s")
    return response

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        FRONTEND_URL,
        "http://localhost:3000",
        "http://localhost:8080",  # Vite default port
        "http://localhost:5173",  # Vite alternative port
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount uploads directory
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

# Include routers
app.include_router(ai.router)
app.include_router(documents.router)
app.include_router(upload.router, prefix="/api", tags=["upload"])


@app.get("/")
async def root():
    """Root endpoint - API information"""
    return {
        "message": "DocuMate AI API",
        "version": "1.0.0",
        "docs": "/docs",
        "status": "running"
    }


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "DocuMate AI Backend",
        "version": "1.0.0"
    }


if __name__ == "__main__":
    # Run with uvicorn
    uvicorn.run(
        "main:app",
        host=BACKEND_HOST,
        port=BACKEND_PORT,
        reload=True,  # Enable auto-reload for development
        log_level="info"
    )
