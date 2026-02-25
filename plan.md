Plan: Six-Phase Improvement Roadmap
Current state: Core editor now loads (Doc schema fix + pendingRawHtml wiring just applied). The major active blockers are: 6 dialogs built but wired to nothing, EditorToolbar unreachable, useAutoSave dead, RAG always fake-"ready", review accept/reject toolbar broken, and RAG indexing silently never runs. Backend has 1,112-line ai_service.py with no tests anywhere.

Phase 1 — Stabilize Core Editing (1–2 weeks)
Goal: Everything already built actually works end-to-end.

Steps

Wire useAutoSave — call it inside DocumentEditor.tsx, pass documentJson and documentId. The hook already debounces saves and writes localStorage drafts; it just needs an entry point.

Fix RAG background task — in documents.py replace background_tasks.add_task(rag_service.index_document, ...) with a _run_rag_index sync wrapper that calls asyncio.run(rag_service.index_document(...)). Without this, the RAG subsystem never indexes anything.

Fix RAG status — in documentStore.ts updateRAGStatus() is hardcoded to return { status: 'ready' }. Replace with a real GET /api/documents/{id}/rag-status call so the status bar in EditorStatusBar.tsx reflects truth.

Fix AI edit preview — ReviewFloatingToolbar.tsx checks editor.isActive('review') (the mark), but AI edits in AISidebar.tsx wrap page divs with data-review-id HTML attributes instead of applying the TipTap Review mark. Fix: after setContent(wrappedHtml), iterate new page nodes and apply the review mark to their ranges so the Accept/Reject toolbar actually fires.

Add smoke tests — add 3 backend tests in backend/tests/test_routes.py: document CRUD, smart-edit returns HTML, chat-message round-trip. Add 2 frontend tests: documentStore load/save cycle, wrapRawHtmlInPages splits on <hr class="page-break">.

Verification: Open a freshly loaded AI-generated document → content renders. Edit via AI → Accept/Reject buttons appear. Wait 3s → auto-save fires. Check /api/documents/{id}/rag-status → status bar updates. pytest backend/tests/ passes.

Phase 2 — Activate Existing Product Surface (1–2 weeks)
Goal: Every UI element already built becomes reachable.

Steps

Wire all 6 dialogs — add isExportOpen, isFindReplaceOpen, isPageSetupOpen, isShareOpen, isVersionHistoryOpen, isKbShortcutsOpen booleans + setters to editorStore.ts. Mount each dialog (e.g. <ExportDialog open={isExportOpen} onClose={...} />) at the bottom of DocumentPage.tsx. No window events needed.

Wire EditorToolbar — import and render EditorToolbar.tsx inside DocumentEditor. Its toggle buttons call editorStore setters from step 1 (Export, Page Setup, etc.).

Wire DocumentOutline — add a collapsible outline panel in DocumentPage driven by isToolbarOpen already in editorStore.

Add command palette — new file frontend/src/components/layout/CommandPalette.tsx. Renders a cmdk dialog on ⌘K / Ctrl+K in useKeyboardShortcuts.ts. Commands: navigate pages, toggle sidebar, insert table, quick AI actions, open dialogs.

Remove dead paths — EditorToolbar currently has hardcoded window.dispatchEvent stubs (the old event bus). Replace all with direct editorStore setter calls.

Verification: Press Ctrl+K → palette opens. Click Export → ExportDialog renders. Toolbar shows bold/italic state. Outline panel lists document headings.

Phase 3 — Natural Language Engine v2 (2–3 weeks)
Goal: Make AI commands predictable, validated, and composable.

Steps

Create html_utils.py — extract clean_html, split_html_into_pages, repair_json_strings, normalize_hr_to_page_div from ai_service.py into backend/services/html_utils.py. Target: reduce ai_service.py from 1,112 to under 500 lines.

Create intent router — new backend/services/intent_router.py. Classifies incoming instruction into: write | format | analyze | research | structure. Moves the JSON-parse-and-dispatch logic out of smart_edit_document.

Add SmartEditLLMResponse Pydantic model — in models.py, define the expected LLM JSON schema. Wrap every json.loads() result with SmartEditLLMResponse(**result) so type mismatches throw ValidationError instead of cascading KeyError crashes.

Add per-call LLM timeout — in llm_provider.py wrap calls with asyncio.wait_for(..., timeout=120.0). Catch TimeoutError → structured user-visible error.

Externalize prompts — create backend/services/prompts/ with .txt files for each of the 6 main prompt templates. Load at startup. This allows iteration without redeploy.

Operation temperature table — replace the hardcoded temperature=0.3 with a dict keyed by action_type (write=0.6, edit=0.2, format=0.1, answer=0.3).

Verification: Send malformed JSON from a stub LLM → 400 with Pydantic ValidationError detail, not 500. LLM call hung 130s → user sees timeout message. ai_service.py line count < 500.

Phase 4 — Knowledge + Citations (2–3 weeks)
Goal: Make the RAG layer visible and useful to the user.

Steps

Surface index state — add an "Index Sources" panel in AISidebar showing current ragStatus (chunks count, last indexed time, any error). Calls real GET /api/documents/{id}/rag-status.

Citation insertion — add /cite slash command. Backend: new POST /api/ai/cite that runs a RAG query, returns the matching chunk with source metadata. Frontend: inserts a TipTap footnote node with the citation text and source label.

Claim verification — in AISidebar, add a "Check claims" quick action. Calls /api/ai/analyze-document with a verify-claims instruction. Returns a list of claims with confidence scores; highlights them using the Review mark.

Bibliography generation — new POST /api/ai/bibliography endpoint. Scans all citation nodes in the document, groups by source, returns formatted bibliography HTML. Insert at end of last page.

Source pinning — in AISidebar chat, assistant messages that used RAG show a "Sources" collapsible section with chunk excerpts and similarity scores, read from a sources array in the API response.

Verification: Ask a factual question in chat → response includes Source chips. Insert citation → footnote node appears. "Check claims" highlights 2+ sentences. Generate bibliography → formatted list inserts on last page.

Phase 5 — Collaboration + Governance (3–4 weeks)
Goal: Multi-user safety, permissions, and audit.

Steps

Auth layer — add python-jose + passlib to requirements.txt. New backend/routes/auth.py: POST /api/auth/register, POST /api/auth/token (JWT). Add get_current_user FastAPI dependency. Gate all document routes behind it.

Workspace ownership — add owner_id and workspace_id columns (migration 006_auth.py) to documents and document_versions. Enforce in all document route handlers.

Secure share tokens — new document_shares table (migration): share_token UUID, expires_at, permission ENUM(view, comment, edit). GET /api/documents/share/{token} returns doc if unexpired.

Comments + suggestion mode — new TipTap mark Comment (similar to Review). POST /api/documents/{id}/comments stores comments server-side. AISidebar shows a "Comments" tab.

Presence — add a WebSocket endpoint WS /api/ws/{doc_id}. Broadcast cursor position + user identity. Frontend shows coloured carets for other users (lightweight, no CRDT yet).

Permissions UI — ShareDialog.tsx (already built) gains real API calls to create/revoke share tokens and set permissions.

Verification: Two browser sessions on same doc → cursors visible. Share link with view-only permission → AI sidebar hidden. Comment on text → thread appears. JWT-less request → 401.

Phase 6 — Scale + Reliability (ongoing)
Goal: Production-grade observability, limits, and capacity.

Steps

Rate limiting — slowapi on POST /api/ai/smart-edit (20/min), generate-content (10/min), research (5/min). Already in limiters.py — wire it to the route decorators and main.py.

Full test pyramid — backend: pytest fixtures with SQLite in-memory DB, test all 17 documents.py routes + key AI service paths (mock LLM). Frontend: vitest unit tests for all stores + wrapRawHtmlInPages. Target 80% coverage.

Observability — structlog JSON logging on all routes. Add POST /health that pings DB + checks env vars. Log LLM latency per model.

Async AI job queue — for long operations (generate-content, research), move to a background job pattern: POST returns job_id, frontend polls GET /api/jobs/{job_id}. Prevents Uvicorn worker exhaustion on slow LLM calls.

Long-document chunked editing — when doc HTML > 12,000 chars (current truncation point), split into semantic chunks, edit only the target chunk, merge back. Replaces the current silent truncation and the "truncated": True warning flag.

CRDT real-time editing — swap Phase 5 presence WebSocket for a Yjs + y-prosemirror binding. TipTap has first-class Yjs support. This enables true conflict-free concurrent editing without a custom OT algorithm.

Verification: pytest --cov=backend --cov-report=term → 80%+. 25 rapid smart-edit calls → 21st returns HTTP 429. Generate 30-page doc → editing page 15 touches only pages 14–16. Two tabs typing simultaneously → no conflicts.

Decisions

Phase 1 is the only unblocking phase — Phases 2–6 can start in parallel once Phase 1 is done
Phase 5 auth via JWT (stateless) preferred over session cookies to stay consistent with the existing apiClient Bearer token pattern
Phase 6 CRDT via Yjs because TipTap has @tiptap/extension-collaboration built on Yjs — no custom OT needed
Claude Sonnet 4.6 • 1x
