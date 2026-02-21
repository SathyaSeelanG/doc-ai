# DocuMate AI — v2.0 Production Improvement Plan

**Created:** 2026-02-21
**Based on:** Full three-agent analysis of entire codebase (backend services, frontend components, TipTap extensions, CSS, database schema, package manifests)

## User's Core Priorities (in order)
1. Edit documents **without content missing or changing** unexpectedly — HIGHEST
2. Better **page formatting** & document layout
3. Better **chat interface**
4. **Performance** optimization & software versioning
5. Architecture cleanliness & security

## What Is Already Fixed (do NOT re-implement)
- `llm_provider.py` — `asyncio.to_thread` + `asyncio.sleep` ✅
- `editorStore.ts` — `pendingRawHtml` replaces 150ms setTimeout hack ✅
- `usePagination.ts` — ResizeObserver + `isPaginatingRef` + `splitDepthRef` ✅
- `error_handler.py` — unified `{success, message, error, detail}` schema ✅
- `image_gen.py` — Pollinations.ai, no broken URLs ✅
- `upload.py` — magic byte MIME detection, extension whitelist ✅
- `PlannerSidebar.tsx` — execute button wired to `handleExecutePlan` ✅
- `models.py` — Pydantic `Field` constraints on all request models ✅

---

## Phase 1 — Document Editing Reliability (Zero Content Loss)

**Objective:** Eliminate every path where AI editing silently loses, changes, or corrupts content.

### 1.1 Fix Quick Action Race Condition

**Problem:** `AISidebar.tsx` `handleQuickAction` wraps the AI call in `setTimeout(..., 50)`. React re-renders in that window — the stale closure fires the wrong instruction. Users accidentally run the wrong AI command.

**Fix:** Remove the `setTimeout` entirely. Call `handleApplyWithInstruction(action.prompt)` directly and synchronously. The function already accepts `overrideInstruction` for exactly this purpose — no delay is needed.

**File:** `frontend/src/components/layout/AISidebar.tsx` — `handleQuickAction` function

---

### 1.2 Fix splitIntoPages Regex Tolerance (Frontend + Backend)

**Problem (frontend):** `AISidebar.tsx` uses `PAGE_BREAK_PATTERN = /<hr\s+class=["']page-break["']\s*\/?>/gi`. If the LLM outputs `<hr class = "page-break">` (extra space around `=`) or single-quotes, the regex silently fails — all pages merge and content after the first break is permanently lost.

**Problem (backend):** Same fragile pattern in `ai_service.py` at lines ~177 and ~745.

**Fix:** Make regex attribute-tolerant: `/<hr[^>]*class=["']page-break["'][^>]*\/?>/gi`. Handles any whitespace, attribute ordering, or self-closing variations.

**Files:**
- `frontend/src/components/layout/AISidebar.tsx` — `PAGE_BREAK_PATTERN` constant
- `backend/services/ai_service.py` — `hr_pattern` in both `split_html_into_pages` and `_split_pages`

---

### 1.3 Preserve TipTap Page Attributes Through HTML Round-Trip

**Problem:** When AI returns HTML, `editor.commands.setContent(finalHtml)` discards TipTap node attributes (`contentAlign`, `header`, `footer`) because the Page extension's `parseHTML` rules must explicitly parse `data-content-align`, `data-header`, `data-footer` from the DOM attributes to restore them as node attrs. If any `parseHTML` rule is missing, the attribute is silently dropped on every AI edit.

**Fix:** Two-part solution:
1. Verify `Page.ts` `addAttributes()` — each attribute must have `parseHTML: element => element.getAttribute('data-xxx')` rule defined.
2. In `AISidebar.tsx`, before calling `setContent`, read all current page nodes' attrs from the editor state. After `setContent` completes, iterate pages and re-apply any custom header/footer text that the AI had no reason to change but may have dropped in the HTML.

**Files:**
- `frontend/src/extensions/Page.ts` — `addAttributes()` parseHTML rules for `contentAlign`, `header`, `footer`
- `frontend/src/components/layout/AISidebar.tsx` — html_update apply block (~line 300–327)

---

### 1.4 Surface AI Edit Failures to the User

**Problem:** `ai_service.py` lines ~587–597: if the LLM fails to return HTML, the code silently returns the original document with `message: "Document updated."` — user believes the edit succeeded when nothing changed. This is a critical trust issue.

**Fix:** When `"html" not in result` (failure case), return a distinct failure response:
```python
return {
    "html": html,
    "message": "The AI could not process this instruction. Please rephrase or try a more specific command.",
    "insert_mode": "replace",
    "edit_failed": True,
    "append_mode": False,
    "page_settings": None
}
```
In `AISidebar.tsx`, check `response.edit_failed === true` — show toast error AND skip the `setContent()` call entirely.

**Files:**
- `backend/services/ai_service.py` — fallback block (~lines 587–597)
- `frontend/src/components/layout/AISidebar.tsx` — response handling after API call

---

### 1.5 Surface Document Truncation Warning to User

**Problem:** `ai_service.py` truncates documents to 12,000 chars with only a server-side log. The LLM edits only the first portion and users assume the whole document was processed.

**Fix:** Add `"truncated": True` flag to the response dict when truncation occurs. In `AISidebar.tsx`, when `response.truncated` is true, show a persistent warning: _"Note: Document exceeded the analysis limit — only the first portion was analyzed. Use a more targeted instruction for better results."_

**Files:**
- `backend/services/ai_service.py` — truncation block in both `edit_document` and `smart_edit_document`
- `frontend/src/components/layout/AISidebar.tsx` — response handler

---

### 1.6 Persist Selected Model Across Sidebar Sessions

**Problem:** `AISidebar.tsx` line ~62: `const [selectedModel, setSelectedModel] = useState<string>('gemini-flash')`. Local component state resets to `gemini-flash` every time the sidebar unmounts/remounts.

**Fix:** Move `selectedModel: string` and `setSelectedModel` to `editorStore.ts` (Zustand module singleton — survives component lifecycle). No localStorage needed.

**Files:**
- `frontend/src/stores/editorStore.ts` — add `selectedModel` field + setter
- `frontend/src/components/layout/AISidebar.tsx` — replace `useState` with `useEditorStore` selector

---

### 1.7 Add Local Draft Backup for Crash Recovery

**Problem:** `useAutoSave.ts` debounces saves. If network fails or browser crashes between auto-saves, all unsaved edits are permanently lost.

**Fix:**
- Before each `saveToBackend()` call, write current `documentJson` + `Date.now()` timestamp to `localStorage` under key `documate_draft_${documentId}`.
- After a successful backend save, delete the localStorage key.
- In `loadDocument()`, check if a localStorage draft exists with a timestamp newer than the server's `updated_at`. If so, show recovery toast: _"Unsaved draft found from [X minutes ago]. [Restore] [Dismiss]"_

**Files:**
- `frontend/src/hooks/useAutoSave.ts` — write before save, clear on success
- `frontend/src/stores/documentStore.ts` — draft recovery check in `loadDocument`

---

### 1.8 Fix Force Save Logic Bug

**Problem:** `documentStore.ts` `saveToBackend(force = false)` — the `isSaving` guard exits before the `isDirty` check, so `force=true` never bypasses the "document not dirty" guard as intended.

**Fix:** Reorder guards so `force=true` skips the dirty check but still respects `isSaving`:
```typescript
if (!documentId) return;
if (isSaving) return;
if (!isDirty && !force) return;
```

**File:** `frontend/src/stores/documentStore.ts` — `saveToBackend` function

---

## Phase 2 — Page Formatting & Document Layout

**Objective:** Fix all visual, print, dark mode, and paper size rendering issues.

### 2.1 Fix CSS Dark Mode for Tables, Code Blocks, and Blockquotes

**Problem:** `index.css` hardcodes `#1e293b` for table headers, `#6366f1`/`#f5f3ff` for blockquotes, and `#0f172a`/`#e2e8f0` for code blocks. These ignore the `.dark` CSS variable system.

**Fix:** Define CSS custom properties in `:root` and override in `.dark`:
```css
:root {
  --editor-th-bg: #1e293b;            --editor-th-color: #ffffff;
  --editor-code-bg: #0f172a;          --editor-code-color: #e2e8f0;
  --editor-blockquote-border: #6366f1;
  --editor-blockquote-bg: #f5f3ff;    --editor-blockquote-color: #4a5568;
  --editor-inline-code-bg: #f1f5f9;   --editor-inline-code-color: #0f172a;
}
.dark {
  --editor-th-bg: #334155;            --editor-th-color: #f1f5f9;
  --editor-code-bg: #1e293b;          --editor-code-color: #e2e8f0;
  --editor-blockquote-border: #818cf8;
  --editor-blockquote-bg: #1e1b4b;    --editor-blockquote-color: #c7d2fe;
  --editor-inline-code-bg: #1e293b;   --editor-inline-code-color: #e2e8f0;
}
```
Replace all hardcoded hex values in `.tiptap` / `.content` rules with `var(--editor-xxx)`.

**File:** `frontend/src/index.css`

---

### 2.2 Fix Print CSS — One Page Per Printed Sheet

**Problem:** No `@media print` rule maps `.page` nodes to actual printed pages. All editor pages run together in one continuous printout.

**Fix:** Add to `@media print` block:
```css
.page {
  page-break-after: always;
  break-after: page;
  box-shadow: none !important;
  margin: 0 !important;
  width: 100% !important;
}
.page:last-child {
  page-break-after: avoid;
  break-after: avoid;
}
```
Hide: sidebar, toolbar, status bar, page setup controls, `[data-print-hide]` elements.

**File:** `frontend/src/index.css`

---

### 2.3 Fix Letter vs A4 Page Size in CSS

**Problem:** `PageNodeView.tsx` sets Letter width via inline styles but A4 depends on the CSS class — mixing inline styles with CSS for the same property is fragile.

**Fix:**
- In `PageNodeView.tsx`, add `data-page-size={pageSettings.size}` to `NodeViewWrapper`.
- In `index.css`:
  ```css
  .page[data-page-size="a4"]     { width: 210mm;   min-height: 297mm; }
  .page[data-page-size="letter"] { width: 215.9mm; min-height: 279.4mm; }
  ```
- Remove duplicate inline width/minHeight from `PageNodeView.tsx`.

**Files:**
- `frontend/src/extensions/PageNodeView.tsx` — add `data-page-size` attribute
- `frontend/src/index.css` — add page-size-specific rules

---

### 2.4 Fix Page Insert HTML Reconstruction Bug

**Problem:** `ai_service.py` lines ~602–613 strips outer `<div data-type="page">` wrappers with a greedy regex `r'<div[^>]*data-type=["\']page["\'][^>]*>([\s\S]*)</div>\s*$'`. The greedy `[\s\S]*` matches from the first `>` to the absolute last `</div>` — any nested `<div>` causes the wrong boundary, corrupting extracted inner HTML.

**Fix:** Replace the greedy regex with the existing depth-tracking `normalize_page_html()` method which correctly extracts inner content using bracket-depth counting.

**File:** `backend/services/ai_service.py` — page insert reconstruction block (~lines 602–613)

---

### 2.5 Extract HTML Utility Functions into html_utils.py

**Problem:** `ai_service.py` (1070 lines) contains three full copies of `clean_html`, `split_pages`, and `repair_json`. Bug fixes must be applied to all three copies manually.

**Fix:** Create `backend/services/html_utils.py`:
```python
def clean_html_maintaining_structure(html: str, allow_divs: bool = False) -> str
def split_html_into_pages(html: str) -> list[str]
def repair_json_strings(s: str) -> str
def normalize_hr_to_page_div(html: str) -> str
```
Update `ai_service.py` to import from `html_utils`. Target: `ai_service.py` drops from 1070 to **under 500 lines**.

**Files to create:** `backend/services/html_utils.py`
**Files to modify:** `backend/services/ai_service.py`

---

### 2.6 Fix PageNodeView Header/Footer Focus Loss

**Problem:** `PageNodeView.tsx` swaps between `<input>` and `<div>` for header/footer based on focus state. The DOM swap causes focus loss — impossible to type in the header without clicking twice.

**Fix:** Always render the `<input>` but toggle `visibility: hidden; pointer-events: none` based on hover/focus state. No DOM swap → no focus loss. Use `useRef` to auto-focus on click.

**File:** `frontend/src/extensions/PageNodeView.tsx` — header and footer sections

---

## Phase 3 — Chat Interface Improvements

**Objective:** Make the AI chat interface responsive, usable, and free of memory leaks.

### 3.1 Cap and Paginate Chat History

**Problem:** `chatStore.ts` loads all history with no limit. After 500+ messages the browser freezes (all messages in DOM simultaneously).

**Fix:**
- In `chatStore.ts`, cap in-memory messages at 200. When length exceeds 200, drop the oldest 50.
- Add `loadOlderMessages(offset: number)` calling `GET /api/ai/chat-history?limit=50&offset=N`.
- In `AISidebar.tsx`, show "Load older messages" button at top of chat when total count > in-memory count.

**Files:** `frontend/src/stores/chatStore.ts`, `frontend/src/components/layout/AISidebar.tsx`

---

### 3.2 Migrate Planner Window Events to Zustand

**Problem:** `PlannerSidebar.tsx` + `AISidebar.tsx` communicate via `window.dispatchEvent(new CustomEvent('planner-execute-step', ...))`. Last remaining window event bus. Risk of memory leaks.

**Fix:** Add to `plannerStore.ts`:
- `pendingInstruction: string | null` + `setPendingInstruction`
- `lastStepCompletedAt: number` (monotonic counter incremented by AISidebar after each step)

Replace all `window.dispatchEvent` / `window.addEventListener` calls with Zustand reads/writes.

**Files:** `frontend/src/stores/plannerStore.ts`, `frontend/src/components/planner/PlannerSidebar.tsx`, `frontend/src/components/layout/AISidebar.tsx`

---

### 3.3 Improve Loading Indicator (Model-Aware + Time-Aware)

**Problem:** Loading indicator cycles static strings on a 1200ms timer with no connection to actual backend progress.

**Fix:**
- Track `requestStartTime` ref when API call begins.
- Display: _"Asking [Model Name]... (Xs)"_ updated every second via `setInterval` (active only while loading).
- After 30s: _"Still working... this is taking longer than usual."_
- After 90s: show **Abort** button (`AbortController`).

**File:** `frontend/src/components/layout/AISidebar.tsx` — loading indicator block

---

### 3.4 Add Message Action Buttons (Copy + Undo)

**Problem:** Chat messages are read-only. No way to copy a response or undo the associated document change.

**Fix:** On hover of any assistant message, show:
- **Copy**: `navigator.clipboard.writeText(msg.content)`
- **Undo**: `editor.commands.undo()` — visible only when `actionType === 'html_update'`

Track `actionType` in `StoreChatMessage` interface.

**Files:** `frontend/src/stores/chatStore.ts`, `frontend/src/components/layout/AISidebar.tsx`

---

### 3.5 Remove DocumentEditor Window Event Bus

**Problem:** `DocumentEditor.tsx` uses `window.addEventListener` for `open-page-setup`, `open-export`, `open-history`, `open-share` dialog triggers.

**Fix:** Add `isPageSetupOpen`, `isExportOpen`, `isHistoryOpen`, `isShareOpen` booleans + setters to `editorStore.ts`. EditorToolbar calls store setters directly. DocumentEditor reads from store.

**Files:** `frontend/src/stores/editorStore.ts`, `frontend/src/components/editor/DocumentEditor.tsx`, `frontend/src/components/editor/EditorToolbar.tsx`

---

## Phase 4 — Software Versioning & Persistence

**Objective:** Add reliable version history, soft delete, and document recovery.

### 4.1 Add Version Sequence Numbers

**Problem:** `document_versions` has no ordinal number. "Restore to version 3" is impossible.

**Fix:** Migration `002_add_version_numbers.py` adds `version_number INTEGER`. Compute in `create_version`:
```python
last = db.query(func.max(DocumentVersion.version_number)).filter_by(doc_id=doc_id).scalar()
version_number = (last or 0) + 1
```
Update `VersionHistoryDialog.tsx` to display _"Version #3 — Jan 15, 2026 14:23"_.

**Files:** `backend/alembic/versions/002_add_version_numbers.py` (new), `backend/db_models.py`, `backend/routes/documents.py`, `backend/models.py`, `frontend/src/components/dialogs/VersionHistoryDialog.tsx`

---

### 4.2 Add Soft Delete for Documents

**Problem:** `routes/documents.py` does hard `db.delete()` — no recovery path.

**Fix:** Migration `003_soft_delete.py` adds `is_deleted BOOLEAN`, `deleted_at TIMESTAMP`. Replace delete with soft-delete. Add:
- `GET /api/documents/trash` — list soft-deleted documents
- `POST /api/documents/{doc_id}/restore` — undelete
- Restore option in `HomePage.tsx` document card menu

**Files:** `backend/alembic/versions/003_soft_delete.py` (new), `backend/db_models.py`, `backend/routes/documents.py`, `frontend/src/pages/HomePage.tsx`

---

### 4.3 Add Compound DB Indexes

**Problem:** All timestamp-ordered queries do full table scans.

**Fix:** Migration `004_compound_indexes.py`:
```sql
CREATE INDEX ix_ai_interactions_doc_timestamp  ON ai_interactions(doc_id, timestamp DESC);
CREATE INDEX ix_document_versions_doc_created  ON document_versions(doc_id, created_at DESC);
CREATE INDEX ix_chat_messages_doc_timestamp    ON chat_messages(doc_id, timestamp DESC);
CREATE INDEX ix_generated_images_doc_id        ON generated_images(doc_id);
```

**File:** `backend/alembic/versions/004_compound_indexes.py` (new)

---

### 4.4 Fix AIInteraction Confidence Column Type

**Problem:** DB stores `confidence` as `Integer (0–100)` but Pydantic uses `float (0.0–1.0)` — inconsistency corrupts audit log.

**Fix:** Migration `005_confidence_float.py`:
```sql
ALTER TABLE ai_interactions ALTER COLUMN confidence TYPE FLOAT USING confidence / 100.0;
```
Update `db_models.py` to `Column(Float, default=0.9)`. Remove `int(... * 100)` in `routes/ai.py`.

**Files:** `backend/alembic/versions/005_confidence_float.py` (new), `backend/db_models.py`, `backend/routes/ai.py`

---

### 4.5 Add Document Size Guard on Save

**Fix:** In `documentStore.ts` `saveToBackend()`:
```typescript
const json = JSON.stringify(documentJson);
if (json.length > 5_000_000) toast.warning('Document is very large (>5MB). Consider splitting.');
if (json.length > 10_000_000) { toast.error('Document too large to save (>10MB).'); return; }
```

**File:** `frontend/src/stores/documentStore.ts`

---

## Phase 5 — AI Pipeline Robustness

**Objective:** Make LLM integration validated, resilient, and observable.

### 5.1 Externalize All LLM System Prompts

**Problem:** Prompts are hardcoded Python string literals — cannot iterate without code changes and redeploy.

**Fix:** Create `backend/services/prompts/` with 6 `.txt` files:
- `smart_edit_system.txt`, `edit_document_general.txt`, `edit_document_resume.txt`
- `content_generation_report.txt`, `content_generation_resume.txt`, `content_section.txt`

Load at `__init__` time:
```python
PROMPT_DIR = Path(__file__).parent / "prompts"
self._smart_edit_system = (PROMPT_DIR / "smart_edit_system.txt").read_text()
```

**Files:** `backend/services/prompts/` (new directory + 6 files), `backend/services/ai_service.py`, `backend/services/content_generator.py`

---

### 5.2 Add Pydantic Validation of LLM JSON Responses

**Problem:** After `json.loads()` succeeds, keys are accessed without type validation — wrong types cause downstream crashes.

**Fix:** Define `SmartEditLLMResponse` Pydantic model. Wrap `SmartEditLLMResponse(**result)` after JSON parse. On `ValidationError`, return safe graceful fallback with `action_type: "answer"`.

**Files:** `backend/models.py`, `backend/services/ai_service.py`

---

### 5.3 Add Per-Call LLM Timeout

**Problem:** No timeout on LLM calls — hung requests exhaust thread pool.

**Fix:** `asyncio.wait_for(asyncio.to_thread(...), timeout=120.0)`. Catch `asyncio.TimeoutError` → user-visible error message.

**File:** `backend/services/llm_provider.py`

---

### 5.4 Fix RAG Background Task Async Mismatch

**Problem:** `background_tasks.add_task(rag_service.index_document, ...)` — BackgroundTasks does not await coroutines. RAG indexing silently never happens.

**Fix:**
```python
def _run_rag_index(doc_id: str, content: str):
    asyncio.run(rag_service.index_document(doc_id, content))
background_tasks.add_task(_run_rag_index, doc_id, db_document.content)
```

**File:** `backend/routes/documents.py`

---

### 5.5 Configurable Temperature Per Operation Type

**Fix:**
```python
OPERATION_TEMPERATURES = {
    "html_update_create": 0.6,
    "html_update_edit":   0.2,
    "page_operation":     0.1,
    "answer":             0.3,
}
```

**File:** `backend/services/ai_service.py`

---

### 5.6 Fix Content Generator Title Extraction

**Problem:** Regex `r'<h1[^>]*>(.*?)</h1>'` breaks on nested elements like `<h1><span>Title</span></h1>`.

**Fix:**
```python
from bs4 import BeautifulSoup
soup = BeautifulSoup(content, 'html.parser')
h1 = soup.find('h1')
title = h1.get_text(strip=True) if h1 else prompt[:60]
```

**File:** `backend/routes/documents.py`

---

## Phase 6 — Architecture Cleanup & Resilience

### 6.1 Add React Error Boundaries

**Fix:** Create `EditorErrorBoundary.tsx` class component. On error: show recovery UI with "Reload Editor" + "Download draft as JSON" buttons. Wrap `<DocumentEditor />` and `<AISidebar />` separately.

**Files:** `frontend/src/components/editor/EditorErrorBoundary.tsx` (new), `frontend/src/pages/DocumentPage.tsx`

---

### 6.2 Split AISidebar Into Subcomponents

Target: `AISidebar.tsx` **under 300 lines**.

| New File | Responsibility |
|----------|---------------|
| `ChatMessageList.tsx` | Message bubbles + markdown + loading indicator |
| `QuickActionsBar.tsx` | Quick action button grid |
| `ModelSelector.tsx` | Model dropdown |
| `SlashCommandPopover.tsx` | `/` command suggestion list |

**Files:** 4 new files in `frontend/src/components/layout/` + modify `AISidebar.tsx`

---

### 6.3 Extract Document Templates From HomePage

**Fix:** Create `frontend/src/lib/documentTemplates.ts` exporting `DOCUMENT_TEMPLATES: Template[]`. Target: `HomePage.tsx` drops to **under 300 lines**.

**Files:** `frontend/src/lib/documentTemplates.ts` (new), `frontend/src/pages/HomePage.tsx`

---

### 6.4 Improve Health Check Endpoint

**Fix:** Expand `/health` to verify DB ping, check API key env vars, return component status:
```json
{ "status": "ok", "database": "connected", "groq": "configured", "gemini": "configured", "rag": "available", "version": "1.0.0" }
```

**File:** `backend/main.py`

---

## Phase 7 — Security & Production Readiness

### 7.1 Add Rate Limiting on AI Endpoints

**Fix:** Add `slowapi`. Apply:
- `POST /api/ai/smart-edit` → `20/minute`
- `POST /api/ai/generate-content` → `10/minute`
- `POST /api/ai/analyze-document` → `10/minute`
- `POST /api/ai/research` → `5/minute`

**Files:** `backend/main.py`, `backend/routes/ai.py`, `backend/requirements.txt`

---

### 7.2 Add Environment Variable Validation at Startup

**Fix:**
```python
REQUIRED_ENV_VARS = ["DATABASE_URL", "GROQ_API_KEY"]
for var in REQUIRED_ENV_VARS:
    if not os.getenv(var):
        raise RuntimeError(f"Required env var '{var}' not set. See README.md.")
```

**File:** `backend/main.py`

---

### 7.3 Add Frontend Unhandled Error Logging

**Fix:** In `main.tsx`:
```typescript
window.addEventListener('unhandledrejection', (e) => {
    console.error('[DocuMate] Unhandled rejection:', e.reason);
    // Production: send to Sentry/LogRocket
});
```

**File:** `frontend/src/main.tsx`

---

## Implementation Sequence

```
Phase 1 (Reliability)     ← START HERE — no dependencies
  1.1 Quick action race condition    (AISidebar.tsx)
  1.2 splitIntoPages regex fix       (AISidebar.tsx + ai_service.py)
  1.3 Preserve page attributes       (Page.ts + AISidebar.tsx)
  1.4 Surface edit failures          (ai_service.py + AISidebar.tsx)
  1.5 Surface truncation warning     (ai_service.py + AISidebar.tsx)
  1.6 Persist selected model         (editorStore.ts + AISidebar.tsx)
  1.7 Local draft backup             (useAutoSave.ts + documentStore.ts)
  1.8 Fix force save bug             (documentStore.ts)

Phase 2 (Page Layout)     ← After Phase 1
  2.1 CSS dark mode variables        (index.css)
  2.2 Print CSS page breaks          (index.css)
  2.3 Letter vs A4 CSS sizes        (index.css + PageNodeView.tsx)
  2.4 Fix page insert reconstruction (ai_service.py)
  2.5 html_utils.py extraction       (new file + ai_service.py)
  2.6 PageNodeView header/footer UX  (PageNodeView.tsx)

Phase 3 (Chat Interface)  ← After Phase 1, parallel with Phase 2
  3.1 Cap + paginate chat history    (chatStore.ts + AISidebar.tsx)
  3.2 Migrate planner window events  (plannerStore.ts + PlannerSidebar + AISidebar)
  3.3 Model-aware loading indicator  (AISidebar.tsx)
  3.4 Message copy + undo actions    (chatStore.ts + AISidebar.tsx)
  3.5 Remove DocumentEditor window events (editorStore.ts + DocumentEditor + EditorToolbar)

Phase 4 (Versioning)      ← After Phase 2; parallel with Phase 3
  4.1 Version sequence numbers       (migration 002 + backend + VersionHistoryDialog.tsx)
  4.2 Soft delete                    (migration 003 + routes + HomePage.tsx)
  4.3 Compound DB indexes            (migration 004)
  4.4 Confidence column type fix     (migration 005 + db_models + routes/ai.py)
  4.5 Document size guard on save    (documentStore.ts)

Phase 5 (AI Pipeline)     ← After Phase 2.5 (needs html_utils.py)
  5.1 Externalize prompts to files   (prompts/ directory + ai_service.py + content_generator.py)
  5.2 Pydantic LLM response validation (models.py + ai_service.py)
  5.3 Per-call LLM timeout           (llm_provider.py)
  5.4 Fix RAG background task        (routes/documents.py)
  5.5 Temperature per operation type (ai_service.py)
  5.6 BeautifulSoup title extraction (routes/documents.py)

Phase 6 (Architecture)    ← After Phase 3 (event bus work done)
  6.1 React error boundaries         (new EditorErrorBoundary.tsx + DocumentPage.tsx)
  6.2 Split AISidebar components     (4 new files + AISidebar.tsx)
  6.3 Extract document templates     (documentTemplates.ts + HomePage.tsx)
  6.4 Health check improvements      (main.py)

Phase 7 (Security)        ← After Phase 4 (DB migrations done)
  7.1 Rate limiting                  (main.py + routes/ai.py + requirements.txt)
  7.2 Env var validation at startup  (main.py)
  7.3 Frontend unhandled error logging (main.tsx)
```

---

## Issue Priority Matrix

| Priority | Issue | Phase | Status |
|----------|-------|-------|--------|
| CRITICAL | Quick action 50ms race condition fires wrong AI command | 1.1 | Pending |
| CRITICAL | splitIntoPages regex drops all content after page break | 1.2 | Pending |
| CRITICAL | TipTap page attrs (header/footer/contentAlign) lost on every AI edit | 1.3 | Pending |
| CRITICAL | AI edit failure silently returns original with "success" message | 1.4 | Pending |
| CRITICAL | Page insert greedy regex corrupts multi-div page HTML | 2.4 | Pending |
| CRITICAL | RAG background task async never executes | 5.4 | Pending |
| HIGH | Document truncation invisible to user | 1.5 | Pending |
| HIGH | Selected model resets to gemini-flash on every sidebar close | 1.6 | Pending |
| HIGH | No local draft backup — crash loses unsaved work | 1.7 | Pending |
| HIGH | Force save logic bug — force=true doesn't work | 1.8 | Pending |
| HIGH | Table/blockquote/code colors broken in dark mode | 2.1 | Pending |
| HIGH | No print CSS — all pages print as one long document | 2.2 | Pending |
| HIGH | ai_service.py 1070 lines with 3 duplicate helper sets | 2.5 | Pending |
| HIGH | Chat history unbounded — freezes UI after 500+ messages | 3.1 | Pending |
| HIGH | Planner still uses window event bus | 3.2 | Pending |
| HIGH | DocumentEditor still uses window events for dialog control | 3.5 | Pending |
| HIGH | No document version sequence numbers | 4.1 | Pending |
| HIGH | Hard delete — no document recovery path | 4.2 | Pending |
| HIGH | Missing compound DB indexes — slow queries | 4.3 | Pending |
| HIGH | LLM JSON response not Pydantic-validated — runtime crashes | 5.2 | Pending |
| HIGH | No LLM call timeout — hung requests exhaust thread pool | 5.3 | Pending |
| MEDIUM | Letter vs A4 paper size CSS fragile | 2.3 | Pending |
| MEDIUM | PageNodeView header/footer loses focus on click | 2.6 | Pending |
| MEDIUM | Loading indicator doesn't show model name or elapsed time | 3.3 | Pending |
| MEDIUM | No message copy/undo actions in chat | 3.4 | Pending |
| MEDIUM | AIInteraction confidence scale mismatch | 4.4 | Pending |
| MEDIUM | Document size guard missing before save | 4.5 | Pending |
| MEDIUM | Prompts hardcoded — can't iterate without redeploy | 5.1 | Pending |
| MEDIUM | Temperature hardcoded 0.3 for all operation types | 5.5 | Pending |
| MEDIUM | Title extraction broken on nested HTML elements | 5.6 | Pending |
| MEDIUM | No React error boundary — crash = blank white page | 6.1 | Pending |
| MEDIUM | AISidebar 680+ lines | 6.2 | Pending |
| MEDIUM | HomePage 698 lines — hardcoded templates | 6.3 | Pending |
| LOW | Health check returns static response | 6.4 | Pending |
| LOW | No rate limiting on AI endpoints | 7.1 | Pending |
| LOW | Missing env var causes cryptic error at runtime | 7.2 | Pending |
| LOW | Unhandled promise rejections are silent | 7.3 | Pending |

---

## Verification Criteria Per Phase

| Phase | How to Verify |
|-------|--------------|
| **Phase 1** | (a) Click quick action twice rapidly → only one AI request fires. (b) Load 5-page doc, ask AI to improve intro → exactly 5 pages, headers/footers preserved. (c) Select Groq model, close sidebar, reopen → Groq still selected. (d) Kill backend mid-save, refresh → draft recovery toast appears. (e) Send request with wrong API key → error toast shown, document unchanged, no false "updated" message. |
| **Phase 2** | (a) Toggle dark mode → table headers, blockquotes, code blocks change to dark-appropriate colors. (b) Print the document → each page on its own printed sheet. (c) Switch to Letter paper → page is 215.9mm wide. (d) Insert page 3 into a 5-page doc → exactly 6 pages with all original content intact. |
| **Phase 3** | (a) Add 250+ messages → "Load older" button appears, UI stays responsive. (b) Run 3-step planner → all steps execute, no `window.dispatchEvent` in DevTools sources. (c) Hover an AI message → Copy and Undo buttons appear. (d) Loading indicator shows model name + elapsed seconds. |
| **Phase 4** | (a) Save doc 3 times → version list shows "Version #1", "#2", "#3". (b) Delete document → disappears from list but shows at `/api/documents/trash`. (c) Restore → reappears in main list. (d) `EXPLAIN ANALYZE SELECT * FROM chat_messages WHERE doc_id=? ORDER BY timestamp DESC LIMIT 50` → Index Scan. |
| **Phase 5** | (a) `ai_service.py` line count under 500. (b) `backend/services/prompts/` has `.txt` files. (c) LLM returns malformed JSON → graceful error, not HTTP 500. (d) LLM call >120s → timeout with user message. (e) `document_indexes.status = 'ready'` after document save. |
| **Phase 6** | (a) Force-throw error in DocumentEditor → error boundary recovery UI, not blank page. (b) `AISidebar.tsx` under 300 lines. (c) `HomePage.tsx` under 300 lines. (d) No `window.dispatchEvent` / `window.addEventListener` remain in frontend sources. |
| **Phase 7** | (a) Call `/api/ai/smart-edit` 25 times in 1 min → 21st returns HTTP 429. (b) Start server without `GROQ_API_KEY` → clear startup error. (c) Unhandled promise rejection → logged in console. |

---

## Critical Files Reference

| File | Phase(s) | Why Critical |
|------|---------|-------------|
| `frontend/src/components/layout/AISidebar.tsx` | 1, 3, 6 | Race condition, page attr preservation, chat, model persistence |
| `backend/services/ai_service.py` | 1, 2, 5 | 1070-line monolith — content loss bugs, duplicate helpers |
| `frontend/src/index.css` | 2 | Dark mode, print CSS, paper size fixes |
| `frontend/src/extensions/Page.ts` | 1 | `parseHTML` rules for attrs to survive HTML round-trips |
| `frontend/src/extensions/PageNodeView.tsx` | 2 | Page size rendering, header/footer UX |
| `frontend/src/stores/editorStore.ts` | 1, 3 | Hub for model selection, dialog state, planner coordination |
| `frontend/src/stores/chatStore.ts` | 3 | Chat capping + older message loading |
| `frontend/src/hooks/useAutoSave.ts` | 1 | Draft backup before every save |
| `frontend/src/stores/documentStore.ts` | 1, 4 | Draft recovery, size guard, force save fix |
| `backend/services/html_utils.py` | 2, 5 | New file — single source of truth for HTML parsing |
| `backend/alembic/versions/` | 4 | 4 new migrations (002–005) |
| `backend/services/llm_provider.py` | 5 | LLM timeout |
| `backend/routes/documents.py` | 4, 5 | Soft delete + RAG background task fix |
| `frontend/src/components/planner/PlannerSidebar.tsx` | 3 | Window event removal |
