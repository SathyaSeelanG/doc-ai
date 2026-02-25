"""
Smoke tests for core DocuMate AI backend routes.
These are fast, in-memory checks — not integration tests requiring a live DB.
"""
import json
import pytest
from unittest.mock import patch, MagicMock, AsyncMock


# ─────────────────────────────────────────────────────────────────────────────
# Document CRUD
# ─────────────────────────────────────────────────────────────────────────────

class TestDocumentCRUD:
    def test_create_document_returns_id(self, client):
        resp = client.post("/api/documents/", json={"title": "Smoke Test Doc"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["success"] is True
        assert "document_id" in data["data"]

    def test_get_document_not_found(self, client):
        resp = client.get("/api/documents/nonexistent-id-000000")
        assert resp.status_code == 404

    def test_create_then_get(self, client):
        create_resp = client.post("/api/documents/", json={"title": "Round-trip"})
        doc_id = create_resp.json()["data"]["document_id"]

        get_resp = client.get(f"/api/documents/{doc_id}")
        assert get_resp.status_code == 200
        doc = get_resp.json()
        assert doc["id"] == doc_id

    def test_list_documents(self, client):
        client.post("/api/documents/", json={"title": "List Test A"})
        client.post("/api/documents/", json={"title": "List Test B"})
        resp = client.get("/api/documents/")
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    def test_soft_delete_then_restore(self, client):
        create_resp = client.post("/api/documents/", json={"title": "Delete Me"})
        doc_id = create_resp.json()["data"]["document_id"]

        del_resp = client.delete(f"/api/documents/{doc_id}")
        assert del_resp.status_code == 200

        # Should not appear in normal list
        get_resp = client.get(f"/api/documents/{doc_id}")
        assert get_resp.status_code == 404

        # Should appear in trash
        trash_resp = client.get("/api/documents/trash")
        assert trash_resp.status_code == 200
        ids = [d["id"] for d in trash_resp.json()]
        assert doc_id in ids

        # Restore
        restore_resp = client.post(f"/api/documents/{doc_id}/undelete")
        assert restore_resp.status_code == 200

        # Should be visible again
        get_resp2 = client.get(f"/api/documents/{doc_id}")
        assert get_resp2.status_code == 200


# ─────────────────────────────────────────────────────────────────────────────
# AI: smart-edit returns HTML
# ─────────────────────────────────────────────────────────────────────────────

FAKE_LLM_EDIT_RESPONSE = json.dumps({
    "action_type": "html_update",
    "html": "<div data-type='page'><p>AI improved content.</p></div>",
    "insert_mode": "replace",
    "append_mode": False,
    "message": "Document updated.",
    "explanation": "Made it better.",
    "page_settings": None,
})


class TestSmartEdit:
    @patch("services.ai_service.AIService._call_llm", new_callable=AsyncMock)
    def test_smart_edit_returns_html(self, mock_llm, client):
        mock_llm.return_value = FAKE_LLM_EDIT_RESPONSE

        # Create a document first
        create_resp = client.post("/api/documents/", json={"title": "Smart Edit Doc"})
        doc_id = create_resp.json()["data"]["document_id"]

        resp = client.post("/api/ai/smart-edit", json={
            "document_id": doc_id,
            "current_html": "<div data-type='page'><p>Original content.</p></div>",
            "instruction": "Make it better",
            "model": "gemini-flash",
            "chat_history": [],
            "context": {},
        })

        assert resp.status_code == 200
        body = resp.json()
        # action_type should be present and html should be a non-empty string
        assert body.get("action_type") == "html_update"
        assert isinstance(body.get("html"), str)
        assert len(body["html"]) > 0

    @patch("services.ai_service.AIService._call_llm", new_callable=AsyncMock)
    def test_smart_edit_failure_returns_edit_failed_flag(self, mock_llm, client):
        """When LLM returns no usable JSON, the API should surface edit_failed = True."""
        mock_llm.return_value = "This is plain text with no JSON."

        create_resp = client.post("/api/documents/", json={"title": "Fail Doc"})
        doc_id = create_resp.json()["data"]["document_id"]

        resp = client.post("/api/ai/smart-edit", json={
            "document_id": doc_id,
            "current_html": "<div data-type='page'><p>Content.</p></div>",
            "instruction": "Intentional fail",
            "model": "gemini-flash",
            "chat_history": [],
            "context": {},
        })

        assert resp.status_code == 200
        body = resp.json()
        # When AI fails, edit_failed should be True (not a silent success)
        assert body.get("edit_failed") is True


# ─────────────────────────────────────────────────────────────────────────────
# Chat message round-trip
# ─────────────────────────────────────────────────────────────────────────────

FAKE_CHAT_RESPONSE = json.dumps({
    "action_type": "answer",
    "message": "Here is the answer to your question.",
    "html": None,
})


class TestChatMessages:
    @patch("services.ai_service.AIService._call_llm", new_callable=AsyncMock)
    def test_chat_message_persisted_and_retrievable(self, mock_llm, client):
        mock_llm.return_value = FAKE_CHAT_RESPONSE

        create_resp = client.post("/api/documents/", json={"title": "Chat Doc"})
        doc_id = create_resp.json()["data"]["document_id"]

        # Send a chat message
        send_resp = client.post("/api/ai/chat/message", json={
            "document_id": doc_id,
            "message": "What is this document about?",
            "current_html": "<div data-type='page'><p>Test.</p></div>",
            "model": "gemini-flash",
            "chat_history": [],
        })
        assert send_resp.status_code == 200
        reply = send_resp.json()
        assert isinstance(reply.get("message"), str)
        assert len(reply["message"]) > 0

        # Retrieve chat history
        history_resp = client.get(f"/api/ai/chat/{doc_id}")
        assert history_resp.status_code == 200
        history = history_resp.json()
        assert isinstance(history, list)
        # At minimum user + assistant messages
        assert len(history) >= 1
