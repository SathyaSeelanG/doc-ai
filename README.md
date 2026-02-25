# DocuMate AI - Full Stack Document Editor with AI

🚀 **A production-ready document editor with natural language AI assistant**

## 🎯 Overview

DocuMate AI combines a rich TipTap editor with an intelligent AI sidebar that processes natural language commands for document styling and formatting.

**Tech Stack:**
- **Frontend:** React 18 + TypeScript + Vite + TipTap + shadcn/ui
- **Backend:** FastAPI (Python 3.11+)
- **AI:** Groq API (Llama-3) + Gemini AI
- **Database:** PostgreSQL
- **Deployment:** Docker + Docker Compose

## ✨ Features

- 📝 **Rich Text Editor**: Full-featured TipTap editor with tables, images, formatting
- 🤖 **AI Assistant**: Natural language commands via Groq API
- 🛡️ **Content Preservation**: Blocks factual content changes (>5% threshold)
- 🎨 **Smart Styling**: AI modifies structure/style, not facts
- 📊 **Audit Trail**: Complete history of all AI actions in PostgreSQL
- 🔄 **Undo/Redo**: Full history management
- 🐳 **Docker Ready**: Complete containerized stack

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose
- Groq API key → [Get here](https://console.groq.com)
- Gemini API key → [Get here](https://aistudio.google.com/app/apikey)

### 1. Clone & Configure

```bash
cd doc-ai
cp .env.example .env
```

Edit `.env` and add your API keys:
```env
GROQ_API_KEY=gsk_YOUR_GROQ_KEY_HERE
GEMINI_API_KEY=YOUR_GEMINI_KEY_HERE
```

### 2. Start with Docker

```bash
docker-compose up --build
```

This will start:
- PostgreSQL database (port 5432)
- FastAPI backend (port 8001)
- React frontend (port 3000)

### 3. Access Application

- **Frontend:** http://localhost:3000
- **Backend API:** http://localhost:8001
- **API Docs:** http://localhost:8001/docs

## 💻 Local Development (without Docker)

### Backend

```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt

# Create .env with API keys and DATABASE_URL
uvicorn main:app --reload --port 8001
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### PostgreSQL

You'll need PostgreSQL running locally:
```bash
# Using Docker
docker run -d \
  --name documate-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=documate \
  -p 5432:5432 \
  postgres:15-alpine
```

Or install PostgreSQL natively and create a database named `documate`.

## 📖 Usage Guide

### Example AI Commands

✅ **Allowed (Style/Structure):**
```
"Make this header bigger and bold"
"Add a 2px blue border around this paragraph"
"Center align the table"
"Change font to Inter"
"Generate an image of a sunset over mountains"
```

❌ **Blocked (Factual Changes):**
```
"Change revenue from $1.2M to $1.5M"  // 🛡️ Content preservation
"Update the date to tomorrow"         // 🛡️ Preserves facts
```

### Content Preservation

The AI will **reject** commands that attempt to modify:
- Numbers & Statistics
- Dates & Timestamps  
- Names & Proper Nouns

Threshold: **5%** factual content changes (configurable via `CONTENT_CHANGE_THRESHOLD`)

## 🏗️ Architecture

```
┌─────────────┐
│   React UI  │  ← TipTap Editor + AI Sidebar
└──────┬──────┘
       │ REST API
┌──────▼───────────────────────┐
│  FastAPI Backend             │
│  ┌────────────────────┐      │
│  │  AI Service        │      │
│  │  (Groq Llama-3)    │      │
│  └────────┬───────────┘      │
│           │                  │
│  ┌────────▼───────────┐      │
│  │  PostgreSQL        │      │
│  │  • Documents       │      │
│  │  • AI Interactions │      │
│  │  • Generated Images│      │
│  └────────────────────┘      │
└──────────────────────────────┘
```

### Data Flow

1. **User types command** → AI Sidebar
2. **Backend processes with Groq LLM** → Returns structured edit instruction
3. **Content preservation check** blocks factual changes
4. **Frontend applies edit** → Updates TipTap editor
5. **Saves to PostgreSQL** → Document + AI interaction history

## 📁 Project Structure

```
doc-ai/
├── backend/
│   ├── services/
│   │   ├── ai_service.py         # Groq LLM integration
│   │   ├── image_gen.py          # Gemini AI images
│   ├── routes/
│   │   ├── ai.py                 # AI command endpoints
│   │   └── documents.py          # Document CRUD
│   ├── database.py               # PostgreSQL connection
│   ├── db_models.py              # SQLAlchemy models
│   ├── models.py                 # Pydantic schemas
│   ├── config.py                 # Environment config
│   └── main.py                   # FastAPI app
├── frontend/
│   └── src/
│       ├── components/
│       │   ├── DocumentEditor.tsx    # TipTap editor
│       │   ├── AISidebar.tsx         # AI chat interface
│       │   └── EditorToolbar.tsx     # Formatting controls
│       ├── pages/
│       │   └── DocumentPage.tsx      # Main application
│       ├── lib/
│       │   ├── api.ts                # HTTP client
│       │   └── types.ts              # TypeScript types
│       └── stores/
│           └── documentStore.ts      # Zustand state
├── docker-compose.yml
└── .env.example
```

## 🔌 API Endpoints

### AI Commands
- `POST /api/ai/process-command` - Process natural language command
- `GET /api/ai/audit/{doc_id}` - Get audit log
- `GET /api/ai/health` - AI service health check

### Documents
- `POST /api/documents/` - Create document
- `GET /api/documents/{doc_id}` - Get document
- `GET /api/documents/` - List all documents
- `PUT /api/documents/{doc_id}` - Update document
- `DELETE /api/documents/{doc_id}` - Delete document
- `POST /api/documents/{doc_id}/generate-image` - Generate AI image

## 🔒 Security Features

- ✅ Input validation on all endpoints (Pydantic models)
- ✅ Content preservation middleware (blocks factual changes)
- ✅ Audit logging in PostgreSQL (every AI action tracked)
- ✅ CORS configuration
- ⚠️ Authentication: **To be implemented** (NextAuth.js planned)

## 🧪 Testing

```bash
# Backend tests
cd backend
pytest

# Frontend tests  
cd frontend
npm test
```

## 🐛 Troubleshooting

### Backend won't start
- Check API keys in `.env`
- Ensure PostgreSQL is running: `docker ps | grep postgres`
- Verify Python 3.11+: `python --version`

### Frontend can't connect to backend
- Check `VITE_API_URL` in `frontend/.env`
- Ensure backend is running on port 8001

### Database connection fails
- Check PostgreSQL is running on port 5432
- Verify `DATABASE_URL` in `.env`
- Test connection: `psql postgresql://postgres:postgres@localhost:5432/documate`

## 📝 Environment Variables

### Backend (.env)
```env
GROQ_API_KEY=your_key
GROQ_ENDPOINT=https://api.groq.com/openai/v1
GROQ_MODEL=llama-3-70b-8192
GEMINI_API_KEY=your_key
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/documate
CONTENT_CHANGE_THRESHOLD=0.05
```

### Frontend (.env)
```env
VITE_API_URL=http://localhost:8001
```

## 🤝 Contributing

See `tasks/` folder for development roadmap.

## 📄 License

[Add your license]

---

**Built with ❤️ using Groq, Gemini AI, PostgreSQL, TipTap, and shadcn/ui**
✅ 1️⃣ Remove HTTPS remote

Inside your project folder:

git remote remove origin
✅ 2️⃣ Add SSH remote

Since your SSH key is added to SathyaSeelanG, use normal SSH URL:

git remote add origin git@github.com:SathyaSeelanG/doc-ai.git

⚠️ Important:
No https
No browser login
Just SSH format exactly like above

✅ 3️⃣ Test SSH connection

Run:

ssh -T git@github.com

If correct, you should see:

Hi SathyaSeelanG! You've successfully authenticated...

If it says sathya-aim, then your SSH key is pointing to wrong account and we fix that.

✅ 4️⃣ Push
git push -u origin main