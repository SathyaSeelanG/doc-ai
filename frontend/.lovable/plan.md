

# DocuMate AI — RAG-Powered Document Editor

## Overview
A split-panel document editor with a TipTap-based rich text canvas on the left and an AI assistant sidebar on the right. The AI processes natural language commands to modify document formatting/structure while preserving content integrity, powered by RAG context retrieval.

## Tech Adaptation
- **Backend**: Lovable Cloud + Supabase edge functions (replacing FastAPI)
- **AI**: Lovable AI Gateway (Gemini/GPT models) via edge functions (replacing local Mistral)
- **Vector Search**: Supabase pgvector extension (replacing ChromaDB)
- **Auth**: Supabase Auth with Google/GitHub OAuth (replacing NextAuth)
- **State**: Zustand for document state management
- **Editor**: TipTap rich text editor with custom extensions

---

## Phase 1: Document Editor Core

### Rich Text Canvas (Left Panel)
- TipTap editor with full formatting toolbar (bold, italic, headings, lists, alignment)
- Custom TipTap extensions for bordered containers, styled blocks, and image placeholders
- Table support with creation, resizing, and styling
- Drag-and-drop image upload
- Document represented internally as structured JSON for AI processing
- Zustand store as single source of truth for document state

### Layout
- Resizable split-panel layout (left: editor, right: AI sidebar)
- Clean, professional UI with a top toolbar for formatting actions

---

## Phase 2: AI Assistant Sidebar (Right Panel)

### Chat Interface
- Natural language command input with streaming AI responses
- Command history with scrollable chat view
- Example command chips: "Make header bigger", "Add border around this section", "Center this table"
- "Apply" button on each AI suggestion to execute the edit
- Real-time preview toggle to see changes before applying

### AI Processing (Edge Function)
- Edge function receives: user command + current document JSON + selected element context
- Sends structured prompt to Lovable AI Gateway enforcing the strict rules:
  - Only modify structure/style, never alter factual content
  - Output structured JSON edit instructions (not free text)
  - Reference exact element IDs from the document
- Returns actionable edit instruction that the frontend applies to the TipTap editor

---

## Phase 3: RAG Pipeline

### Document Indexing
- When a document is loaded/modified, chunk it by semantic elements (headings, paragraphs, tables)
- Generate embeddings via Lovable AI Gateway and store in Supabase pgvector
- Each chunk linked to its document session

### Context Retrieval
- For each user command, retrieve top-3 most relevant document chunks
- Inject retrieved context into the AI prompt for better understanding
- RAG status badge showing "Context: X chunks loaded" indicator

---

## Phase 4: Content Safeguards

### Content Preservation
- Before applying any AI edit: diff original vs modified content
- If >5% of factual text changes, show a confirmation dialog to the user
- Visual diff preview showing what will change

### Undo & Audit
- "Undo AI" button that instantly reverts the last AI-applied change
- Full undo/redo stack for all AI actions
- Audit log panel showing all AI actions with timestamp, command, and result

---

## Phase 5: Authentication & Persistence

### Auth
- Supabase Auth with Google and GitHub OAuth providers
- Protected routes — must be logged in to use the editor

### Document Storage
- Save/load documents to Supabase database
- Document list/dashboard for managing multiple documents
- Auto-save functionality

