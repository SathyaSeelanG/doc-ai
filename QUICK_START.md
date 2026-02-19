# Quick Start Guide - DocuMate AI (Simplified)

## 1-Minute Setup ⚡

### Step 1: Configure API Keys
```bash
cp .env.example .env
# Edit .env and add your keys:
# GROQ_API_KEY=your_key_here
# GEMINI_API_KEY=your_key_here
```

### Step 2: Start Application
```bash
docker-compose up --build
```

### Step 3: Open Application
- Frontend: http://localhost:3000
- Backend API: http://localhost:8001/docs

---

## Architecture (Simple!)

```
┌─────────────────┐
│  React Frontend │  :3000
└────────┬────────┘
         │
┌────────▼────────┐
│ FastAPI Backend │  :8001
│   + Groq AI     │
└────────┬────────┘
         │
┌────────▼────────┐
│   PostgreSQL    │  :5432
└─────────────────┘
```

## Common Commands

### Start/Stop
```bash
# Start all services
docker-compose up

# Start in background
docker-compose up -d

# Stop all services
docker-compose down

# Stop and remove volumes (fresh start)
docker-compose down -v
```

### Database Access
```bash
# Connect to PostgreSQL
docker exec -it documate-postgres psql -U postgres -d documate

# Backup database
docker exec documate-postgres pg_dump -U postgres documate > backup.sql

# Restore database
cat backup.sql | docker exec -i documate-postgres psql -U postgres -d documate
```

### Logs
```bash
# View all logs
docker-compose logs

# Follow logs
docker-compose logs -f

# Specific service
docker-compose logs backend
docker-compose logs frontend
docker-compose logs postgres
```

### Reset Everything
```bash
# Remove all containers, volumes, and images
docker-compose down -v --rmi all

# Rebuild from scratch
docker-compose up --build
```

---

## Endpoints

### Documents
- `POST /api/documents/` - Create new document
- `GET /api/documents/` - List all documents  
- `GET /api/documents/{id}` - Get document
- `PUT /api/documents/{id}` - Update document
- `DELETE /api/documents/{id}` - Delete document

### AI Commands
- `POST /api/ai/process-command` - Process AI command
- `GET /api/ai/audit/{doc_id}` - Get AI history
- `GET /api/ai/health` - Health check

### Images
- `POST /api/documents/{id}/generate-image` - Generate AI image

---

## Example AI Commands

### ✅ Style Changes (Allowed)
```
"Make the header bigger"
"Change the font to Arial"
"Add a blue border"
"Center align this text"
"Make it bold"
```

### ❌ Content Changes (Blocked)
```
"Change the price from $100 to $200"
"Update the date to tomorrow"
"Replace John with Jane"
```

---

## Environment Variables

### Required
```env
GROQ_API_KEY=gsk_...           # Get from console.groq.com
GEMINI_API_KEY=AI...           # Get from aistudio.google.com
```

### Optional
```env
DATABASE_URL=postgresql://...  # Auto-configured in Docker
CONTENT_CHANGE_THRESHOLD=0.05  # 5% factual change limit
GROQ_MODEL=llama-3-70b-8192   # Default model
```

---

## Troubleshooting

### Backend won't start
```bash
# Check if PostgreSQL is ready
docker ps | grep postgres

# View backend logs
docker logs documate-backend

# Restart backend
docker-compose restart backend
```

### Frontend connection issues
```bash
# Check backend is running
curl http://localhost:8001/health

# Rebuild frontend
docker-compose up --build frontend
```

### Database issues
```bash
# Reset database
docker-compose down -v
docker-compose up postgres -d
docker-compose up backend
```

---

## Development Mode

### Local Backend (without Docker)
```bash
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
pip install -r requirements.txt

# Start PostgreSQL in Docker
docker run -d -p 5432:5432 \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=documate \
  postgres:15-alpine

# Run backend
uvicorn main:app --reload --port 8001
```

### Local Frontend (without Docker)
```bash
cd frontend
npm install
npm run dev
```

---

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite + TipTap
- **Backend**: Python 3.11 + FastAPI
- **Database**: PostgreSQL 15
- **AI**: Groq (Llama-3) + Gemini
- **Deployment**: Docker Compose

---

**That's it! Simple, fast, and easy to maintain. 🚀**
