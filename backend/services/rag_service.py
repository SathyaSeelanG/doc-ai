"""
RAG (Retrieval-Augmented Generation) service.

Responsibilities:
1. Chunk document HTML into semantically meaningful text pieces.
2. Embed chunks using sentence-transformers (all-MiniLM-L6-v2, runs locally).
3. Store embeddings in ChromaDB (persistent, in-process, no external service needed).
4. Retrieve top-K most relevant chunks for a query using cosine similarity.

ChromaDB persists to disk at CHROMA_PERSIST_DIR. The embedding model is loaded
once at service initialization to avoid cold-start delays on first request.
"""

import logging
import asyncio
from concurrent.futures import ThreadPoolExecutor
from typing import List, Dict, Any, Optional

from bs4 import BeautifulSoup

from config import (
    CHROMA_PERSIST_DIR,
    CHROMA_COLLECTION_NAME,
    EMBEDDING_MODEL,
    RAG_CHUNK_SIZE,
    RAG_CHUNK_OVERLAP,
    RAG_TOP_K,
)
from models import DocumentChunk

logger = logging.getLogger(__name__)


def _try_import_rag_deps():
    """
    Lazy-import heavy RAG dependencies so the backend can still start
    even if chromadb / sentence-transformers are not yet installed.
    Returns (chromadb_module, SentenceTransformer_class) or (None, None).
    """
    try:
        import chromadb
        from chromadb.config import Settings
        from sentence_transformers import SentenceTransformer
        return chromadb, Settings, SentenceTransformer
    except ImportError as e:
        logger.warning(f"⚠️  RAG dependencies not available: {e}. Run: pip install chromadb sentence-transformers")
        return None, None, None


class RAGService:
    """
    Manages vector indexing and semantic retrieval for documents.
    Thread-safe singleton — ChromaDB client is initialized once.
    """

    def __init__(self):
        self._available = False
        self._embed_model = None
        self._chroma_client = None
        self._collection = None
        
        chromadb, Settings, SentenceTransformer = _try_import_rag_deps()

        if chromadb is None:
            logger.warning("⚠️  RAG service running in degraded mode (no vector search dependencies)")
            return

        try:
            logger.info(f"🔧 Initializing ChromaDB at: {CHROMA_PERSIST_DIR}")
            self._chroma_client = chromadb.PersistentClient(
                path=CHROMA_PERSIST_DIR,
                settings=Settings(anonymized_telemetry=False),
            )
            self._collection = self._chroma_client.get_or_create_collection(
                name=CHROMA_COLLECTION_NAME,
                metadata={"hnsw:space": "cosine"},
            )

            logger.info(f"🧠 Loading embedding model: {EMBEDDING_MODEL}")
            self._embed_model = SentenceTransformer(EMBEDDING_MODEL)
            
            self._available = True
            # CPU-bound tasks (BS4, Embedding) run here to avoid blocking the event loop
            self._executor = ThreadPoolExecutor(max_workers=3)
            logger.info("✅ RAG service initialized")
        except Exception as e:
            logger.error(f"❌ RAG Initialization failed: {e}")
            self._available = False

    # ── HTML text extraction ──────────────────────────────────────────────────

    def _extract_text(self, html: str) -> str:
        """Strip HTML tags using BeautifulSoup, preserving whitespace."""
        soup = BeautifulSoup(html, "html.parser")
        return soup.get_text(separator=" ", strip=True)

    # ── Chunking ──────────────────────────────────────────────────────────────

    def _chunk_text(self, text: str, doc_id: str) -> List[DocumentChunk]:
        """
        Sliding-window chunking.
        Produces chunks of RAG_CHUNK_SIZE chars with RAG_CHUNK_OVERLAP overlap.
        """
        chunks: List[DocumentChunk] = []
        start = 0
        idx = 0
        while start < len(text):
            end = min(start + RAG_CHUNK_SIZE, len(text))
            chunk_text = text[start:end].strip()
            if chunk_text:
                chunks.append(DocumentChunk(
                    chunk_id=f"{doc_id}_chunk_{idx}",
                    element_id=doc_id,
                    element_type="text_chunk",
                    content=chunk_text,
                    metadata={
                        "doc_id": doc_id,
                        "chunk_index": idx,
                        "start_char": start,
                        "end_char": end,
                    },
                ))
                idx += 1
            start += RAG_CHUNK_SIZE - RAG_CHUNK_OVERLAP
        return chunks

    # ── Indexing ──────────────────────────────────────────────────────────────

    async def index_document(self, doc_id: str, html_content: str) -> int:
        """
        Index a document into ChromaDB (Async/Non-blocking).
        
        Offloads heavy CPU tasks (HTML parsing, chunking, embedding) to a thread pool.
        """
        if not self._available:
            return 0

        loop = asyncio.get_running_loop()

        # 1. Cleanup old chunks (I/O bound but running in thread for safety)
        await loop.run_in_executor(self._executor, self._delete_document_chunks, doc_id)

        # 2. Extract text from HTML (CPU bound)
        plain_text = await loop.run_in_executor(self._executor, self._extract_text, html_content)
        
        if not plain_text.strip():
            logger.warning(f"⚠️  Document {doc_id} has no extractable text")
            return 0

        # 3. Create Chunks (CPU bound)
        chunks = await loop.run_in_executor(self._executor, self._chunk_text, plain_text, doc_id)
        if not chunks:
            return 0

        # 4. Generate Embeddings (Heavy CPU bound)
        texts = [c.content for c in chunks]
        embeddings = await loop.run_in_executor(
            self._executor, 
            lambda: self._embed_model.encode(texts, show_progress_bar=False).tolist()
        )

        # 5. Upsert to ChromaDB (I/O + CPU bound)
        def _upsert():
            self._collection.upsert(
                ids=[c.chunk_id for c in chunks],
                documents=texts,
                embeddings=embeddings,
                metadatas=[c.metadata for c in chunks],
            )
        
        await loop.run_in_executor(self._executor, _upsert)

        logger.info(f"✅ Indexed {len(chunks)} chunks for document {doc_id}")
        return len(chunks)

    def _delete_document_chunks(self, doc_id: str) -> None:
        """Delete all ChromaDB chunks belonging to a document."""
        try:
            existing = self._collection.get(where={"doc_id": {"$eq": doc_id}})
            if existing["ids"]:
                self._collection.delete(ids=existing["ids"])
                logger.info(f"🗑️  Deleted {len(existing['ids'])} old chunks for {doc_id}")
        except Exception as e:
            logger.warning(f"⚠️  Could not delete old chunks for {doc_id}: {e}")

    # ── Retrieval ─────────────────────────────────────────────────────────────

    def retrieve(
        self,
        doc_id: str,
        query: str,
        top_k: int = RAG_TOP_K,
    ) -> List[DocumentChunk]:
        """
        Retrieve top-K most semantically relevant chunks for a query.
        Results are filtered to chunks belonging to doc_id only.

        Returns empty list if RAG is unavailable or no chunks exist.
        """
        if not self._available:
            return []

        try:
            query_embedding = self._embed_model.encode([query]).tolist()[0]

            results = self._collection.query(
                query_embeddings=[query_embedding],
                n_results=min(top_k, max(1, self._collection.count())),
                where={"doc_id": {"$eq": doc_id}},
                include=["documents", "metadatas", "distances"],
            )

            chunks: List[DocumentChunk] = []
            for i, chunk_id in enumerate(results["ids"][0]):
                score = 1.0 - results["distances"][0][i]  # cosine similarity (0–1)
                chunks.append(DocumentChunk(
                    chunk_id=chunk_id,
                    element_id=doc_id,
                    element_type="text_chunk",
                    content=results["documents"][0][i],
                    metadata=results["metadatas"][0][i],
                    score=score,
                ))
            return chunks

        except Exception as e:
            logger.warning(f"⚠️  Retrieval failed for {doc_id}: {e}")
            return []

    def get_index_info(self, doc_id: str) -> Dict[str, Any]:
        """Return chunk count for a document without fetching embeddings."""
        if not self._available:
            return {"chunk_count": 0}
        try:
            result = self._collection.get(where={"doc_id": {"$eq": doc_id}})
            return {"chunk_count": len(result["ids"])}
        except Exception:
            return {"chunk_count": 0}

    @property
    def is_available(self) -> bool:
        return self._available


# ── Singleton ──────────────────────────────────────────────────────────────────

_rag_service: Optional[RAGService] = None


def get_rag_service() -> RAGService:
    """Return the global RAGService singleton."""
    global _rag_service
    if _rag_service is None:
        _rag_service = RAGService()
    return _rag_service
