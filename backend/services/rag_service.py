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
    import re as _re

    def _extract_text(self, html: str) -> str:
        """Strip HTML tags with structure preservation (newlines for blocks)."""
        soup = BeautifulSoup(html, "html.parser")
        
        # Ensure block-level elements have spacing
        for tag in ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div', 'li', 'blockquote', 'tr']:
            for node in soup.find_all(tag):
                node.insert_before('\n\n')
                node.insert_after('\n\n')

        text = soup.get_text(separator=" ")
        # Condense whitespace but preserve double newlines
        text = _re.sub(r'[ \t]+', ' ', text)
        text = _re.sub(r'\n\s*\n', '\n\n', text)
        return text.strip()

    # ── Chunking ──────────────────────────────────────────────────────────────

    def _chunk_text(self, text: str, doc_id: str) -> List[DocumentChunk]:
        """
        Recursive character splitting.
        Tries to split by [double-newlines, newlines, sentences, spaces] in order.
        """
        raw_chunks = self._recursive_split(text, ["\n\n", "\n", ". ", " "], RAG_CHUNK_SIZE)
        
        chunks: List[DocumentChunk] = []
        for idx, chunk_text in enumerate(raw_chunks):
            content = chunk_text.strip()
            if not content:
                continue
                
            chunks.append(DocumentChunk(
                chunk_id=f"{doc_id}_chunk_{idx}",
                element_id=doc_id,
                element_type="text_chunk",
                content=content,
                metadata={
                    "doc_id": doc_id,
                    "chunk_index": idx,
                    "length": len(content),
                },
            ))
        return chunks

    def _recursive_split(self, text: str, separators: List[str], max_size: int) -> List[str]:
        """Recursively splits text using the best available separator."""
        if len(text) <= max_size:
            return [text]

        # Find the highest-priority separator that actually exists in this block
        current_sep = None
        remaining_seps = []
        for i, sep in enumerate(separators):
            if sep in text:
                current_sep = sep
                remaining_seps = separators[i+1:]
                break
        
        if not current_sep:
            # Hard cutoff if no separators found
            return [text[:max_size]] + self._recursive_split(text[max_size:], separators, max_size)

        parts = text.split(current_sep)
        final_chunks = []
        current_buffer = ""

        for part in parts:
            # If a single part is still too big, recurse it with remaining separators
            if len(part) > max_size:
                if current_buffer:
                    final_chunks.append(current_buffer)
                    current_buffer = ""
                final_chunks.extend(self._recursive_split(part, remaining_seps, max_size))
            elif len(current_buffer) + len(part) + len(current_sep) <= max_size:
                current_buffer += (current_sep if current_buffer else "") + part
            else:
                if current_buffer:
                    final_chunks.append(current_buffer)
                current_buffer = part

        if current_buffer:
            final_chunks.append(current_buffer)
        
        return final_chunks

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
            query_tokens = set(query.lower().split())

            for i, chunk_id in enumerate(results["ids"][0]):
                content = results["documents"][0][i]
                vector_score = 1.0 - results["distances"][0][i]  # cosine similarity
                
                # Re-ranking heuristic: density of query terms in the chunk
                content_lower = content.lower()
                matches = sum(1 for token in query_tokens if token in content_lower)
                keyword_score = matches / len(query_tokens) if query_tokens else 0
                
                # Hybrid Score: 70% vector, 30% keyword density
                final_score = (vector_score * 0.7) + (keyword_score * 0.3)

                chunks.append(DocumentChunk(
                    chunk_id=chunk_id,
                    element_id=doc_id,
                    element_type="text_chunk",
                    content=content,
                    metadata=results["metadatas"][0][i],
                    score=final_score,
                ))

            # Re-sort by hybrid score
            chunks.sort(key=lambda x: x.score, reverse=True)
            return chunks

        except Exception as e:
            logger.warning(f"⚠️  Retrieval failed for {doc_id}: {e}")
            return []

    def global_search(
        self,
        query: str,
        limit: int = 10,
    ) -> List[DocumentChunk]:
        """
        Search across all indexed documents for the most relevant chunks.
        """
        if not self._available:
            return []

        try:
            query_embedding = self._embed_model.encode([query]).tolist()[0]

            results = self._collection.query(
                query_embeddings=[query_embedding],
                n_results=min(limit, max(1, self._collection.count())),
                include=["documents", "metadatas", "distances"],
            )

            chunks: List[DocumentChunk] = []
            query_tokens = set(query.lower().split())

            for i, chunk_id in enumerate(results["ids"][0]):
                content = results["documents"][0][i]
                doc_id = results["metadatas"][0][i].get("doc_id")
                vector_score = 1.0 - results["distances"][0][i]
                
                content_lower = content.lower()
                matches = sum(1 for token in query_tokens if token in content_lower)
                keyword_score = matches / len(query_tokens) if query_tokens else 0
                
                final_score = (vector_score * 0.7) + (keyword_score * 0.3)

                chunks.append(DocumentChunk(
                    chunk_id=chunk_id,
                    element_id=doc_id,
                    element_type="text_chunk",
                    content=content,
                    metadata=results["metadatas"][0][i],
                    score=final_score,
                ))

            chunks.sort(key=lambda x: x.score, reverse=True)
            return chunks

        except Exception as e:
            logger.warning(f"⚠️  Global search failed: {e}")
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
